package br.com.beep.caixa

import android.app.admin.DevicePolicyManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.os.UserManager
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Trava antifurto do tablet do caixa (pedido de Tom, 07/12/2026).
 *
 * Armada quando: a trava está ligada (Painel), o quiosque está ligado e o tablet já foi visto no carregador.
 * - Saiu do carregador: aviso na tela "recoloque no carregador" (fase "pre") e o sensor de movimento passa a vigiar.
 * - Saiu do carregador E foi mexido/levantado: ALARME (sirene no máximo, tela vermelha, o caixa grava vídeo e áudio
 *   e avisa o dono). Só tirar da tomada (queda de energia) não dispara a sirene.
 * - Desligado ou reiniciado sem o PIN: avisa na hora (se ainda houver internet) e, quando religar, dispara o alarme,
 *   menos quando desligou e religou no carregador (reiniciado no lugar, sem sair da loja): aí só o aviso.
 * - Desarma com o PIN do quiosque: fica 30 min em manutenção (o abastecedor pode mexer no tablet).
 *
 * A gravação, o envio do vídeo e o aviso ao dono são feitos pelo site do caixa (window.beepTrava).
 */
object Trava : SensorEventListener {
    private const val PREFS = "pagnow_trava"
    const val MANUTENCAO_MIN = 30
    /** A sirene toca por até 3 minutos (depois a tela continua vermelha até o PIN). */
    private const val SIRENE_MS = 3 * 60_000L
    /** Quanto o tablet precisa inclinar (em graus) em relação a como estava para contar como "levantado". */
    private const val ANGULO_MAX = 25.0
    /** Batida/sacudida forte (m/s² acima da gravidade). */
    private const val SACUDIDA = 4.0f

    private lateinit var app: Context
    private val ui = Handler(Looper.getMainLooper())
    private val prefs get() = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** O caixa (MainActivity) recebe as mudanças: fase = pre | alarme | desligando | normal | desarmado. */
    @Volatile var aoMudar: ((fase: String, motivo: String) -> Unit)? = null

    @Volatile var estado = "normal"; private set
    @Volatile var motivo = ""; private set

    val ligada get() = prefs.getBoolean("ligada", true)
    private val viuCarregador get() = prefs.getBoolean("viu_carregador", false)
    val manutencaoAte get() = prefs.getLong("manutencao_ate", 0L)
    fun emManutencao() = System.currentTimeMillis() < manutencaoAte
    fun armada() = ligada && viuCarregador && Quiosque.ligado && !Quiosque.emPausa() && !emManutencao()

    fun iniciar(ctx: Context) {
        app = ctx.applicationContext
        val f = IntentFilter().apply {
            addAction(Intent.ACTION_POWER_CONNECTED)
            addAction(Intent.ACTION_POWER_DISCONNECTED)
            addAction(Intent.ACTION_SHUTDOWN)
            addAction("android.intent.action.QUICKBOOT_POWEROFF")
            addAction(Intent.ACTION_SCREEN_OFF)
        }
        try { app.registerReceiver(receptor, f) } catch (e: Throwable) { Diag.log("trava: receptor falhou: ${e.message}") }
        if (naTomada()) prefs.edit().putBoolean("viu_carregador", true).apply()
        // estava em alarme quando o app fechou: continua em alarme
        val salvo = prefs.getString("estado", "normal") ?: "normal"
        if (salvo == "alarme") ui.postDelayed({ disparar(prefs.getString("motivo", "movimento") ?: "movimento", reaviso = true) }, 4000)
        // desligaram o tablet sem o PIN: ao religar, alarme, a não ser que ele nunca tenha saído do carregador
        else if (prefs.getBoolean("desligou", false)) {
            val estavaNaTomada = prefs.getBoolean("desligou_na_tomada", false)
            prefs.edit().remove("desligou").remove("desligou_na_tomada").apply()
            when {
                !ligada || !Quiosque.ligado -> {}
                emManutencao() -> Diag.log("trava: religou em manutenção (PIN), sem alarme")
                // desligou e religou no carregador: alguém reiniciou o tablet no lugar (teste, travamento). O dono
                // já foi avisado na hora de desligar; sirene só se ele religar fora do carregador.
                estavaNaTomada && naTomada() -> Diag.log("trava: religou no carregador (não saiu do lugar), sem alarme")
                else -> ui.postDelayed({ disparar("religou") }, 6000)
            }
        } else if (!naTomada() && armada()) ui.postDelayed({ saiuDaTomada() }, 2000)
    }

    fun naTomada(): Boolean = try {
        val i = app.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        (i?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0
    } catch (_: Throwable) { true }

    private fun bateria(): Int = try {
        (app.getSystemService(Context.BATTERY_SERVICE) as BatteryManager).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
    } catch (_: Throwable) { 100 }

    private val receptor = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            when (i.action) {
                Intent.ACTION_POWER_CONNECTED -> voltouATomada()
                Intent.ACTION_POWER_DISCONNECTED -> saiuDaTomada()
                Intent.ACTION_SCREEN_OFF -> telaApagou()
                else -> desligando()
            }
        }
    }

    /** Configuração do Painel (vem junto com o quiosque). */
    fun definirLigada(sim: Boolean) {
        if (sim == ligada) return
        prefs.edit().putBoolean("ligada", sim).apply()
        Diag.log("trava: ${if (sim) "ligada" else "desligada"} pelo Painel")
        if (!sim && estado != "normal") parar("desarmado")
    }

    private fun mudar(fase: String, m: String) {
        estado = if (fase == "pre" || fase == "alarme") fase else "normal"
        motivo = m
        prefs.edit().putString("estado", estado).putString("motivo", m).apply()
        try { aoMudar?.invoke(fase, m) } catch (_: Throwable) {}
    }

    // ---------- carregador ----------
    private fun saiuDaTomada() {
        if (!armada() || estado != "normal") return
        Diag.log("trava: saiu do carregador")
        mudar("pre", "carregador")
        vigiar(true)
    }

    private fun voltouATomada() {
        prefs.edit().putBoolean("viu_carregador", true).apply()
        if (estado == "pre") { vigiar(false); mudar("normal", "carregador") }
    }

    /**
     * Apertaram o botão de desligar (toque curto apaga a tela). Na tomada a tela do caixa não apaga sozinha
     * (quiosque), então apagar na tomada é sempre o botão: com o quiosque ligado a tela acende de novo na hora,
     * com ou sem a trava, e também em manutenção (para desligar de verdade, segurar o botão). Só não acende
     * durante a pausa de Ajustes do Android. Fora da tomada só reacende durante o aviso ou o alarme
     * (numa queda de energia a tela pode apagar para poupar bateria).
     */
    private var ultimoAvisoTela = 0L
    private fun telaApagou() {
        val tomada = naTomada()
        val reacender = (estado != "normal") || (tomada && Quiosque.ligado && !Quiosque.emPausa())
        if (!reacender) return
        val agora = SystemClock.elapsedRealtime()
        if (agora - ultimoAvisoTela > 60_000L) { ultimoAvisoTela = agora; Diag.log("tela apagada pelo botão: acendendo de novo") }
        ui.postDelayed({ acordarTela(); Quiosque.voltarParaFrente() }, 250)
    }

    // ---------- desligar sem PIN ----------
    private fun desligando() {
        if (!ligada || !Quiosque.ligado || emManutencao() || Quiosque.emPausa()) return
        // bateria acabando (queda de energia longa): o Android desliga sozinho, não é furto
        if (!naTomada() && bateria() <= 3) { Diag.log("trava: desligou por bateria"); return }
        val tomada = naTomada()
        prefs.edit().putBoolean("desligou", true).putBoolean("desligou_na_tomada", tomada).commit()
        Diag.log("trava: tablet desligando sem PIN (${if (tomada) "no carregador" else "fora do carregador"})")
        try { aoMudar?.invoke("desligando", "desligou") } catch (_: Throwable) {}
    }

    // ---------- sensor de movimento ----------
    private var vigiando = false
    private val g = FloatArray(3)
    private var base: FloatArray? = null
    private var amostras = 0
    private var foraDesde = 0L
    private val batidas = ArrayDeque<Long>()

    private fun vigiar(sim: Boolean) {
        val sm = app.getSystemService(Context.SENSOR_SERVICE) as SensorManager
        if (sim && !vigiando) {
            val s = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
            if (s == null) { Diag.log("trava: tablet sem sensor de movimento"); return }
            base = null; amostras = 0; foraDesde = 0L; batidas.clear()
            vigiando = sm.registerListener(this, s, SensorManager.SENSOR_DELAY_GAME)
        } else if (!sim && vigiando) { sm.unregisterListener(this); vigiando = false }
    }

    override fun onSensorChanged(e: SensorEvent) {
        val a = 0.85f
        for (k in 0..2) g[k] = a * g[k] + (1 - a) * e.values[k]
        amostras++
        if (amostras < 25) return
        val b = base ?: g.clone().also { base = it }
        val agora = SystemClock.elapsedRealtime()
        // inclinou (levantou o tablet do suporte)
        val ang = angulo(b, g)
        if (ang > ANGULO_MAX) { if (foraDesde == 0L) foraDesde = agora; if (agora - foraDesde > 400) { disparar("movimento"); return } }
        else foraDesde = 0L
        // sacudidas/batidas fortes seguidas (arrancar do suporte)
        val m = sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2])
        if (abs(m - SensorManager.GRAVITY_EARTH) > SACUDIDA) {
            batidas.addLast(agora)
            while (batidas.isNotEmpty() && agora - batidas.first() > 2000) batidas.removeFirst()
            if (batidas.size >= 4) disparar("movimento")
        }
    }
    override fun onAccuracyChanged(s: Sensor?, p: Int) {}

    private fun angulo(x: FloatArray, y: FloatArray): Double {
        val nx = sqrt((x[0] * x[0] + x[1] * x[1] + x[2] * x[2]).toDouble())
        val ny = sqrt((y[0] * y[0] + y[1] * y[1] + y[2] * y[2]).toDouble())
        if (nx < 1 || ny < 1) return 0.0
        val c = ((x[0] * y[0] + x[1] * y[1] + x[2] * y[2]) / (nx * ny)).coerceIn(-1.0, 1.0)
        return Math.toDegrees(acos(c))
    }

    // ---------- alarme ----------
    fun disparar(m: String, reaviso: Boolean = false) {
        if (estado == "alarme" && !reaviso) return
        vigiar(false)
        Diag.log("trava: ALARME ($m)")
        acordarTela()
        Quiosque.voltarParaFrente()
        sirene(true)
        mudar("alarme", m)
    }

    /** Desarma com o PIN do quiosque. Fica MANUTENCAO_MIN minutos sem vigiar. */
    fun desarmar(pin: String): Boolean {
        if (!Quiosque.conferirPin(pin)) return false
        manutencao()
        return true
    }

    /** PIN certo (no alarme ou na área do responsável): MANUTENCAO_MIN minutos sem vigiar; para o alarme se estiver tocando. */
    fun manutencao() {
        prefs.edit().putLong("manutencao_ate", System.currentTimeMillis() + MANUTENCAO_MIN * 60_000L).remove("desligou").apply()
        Diag.log("trava: manutenção por $MANUTENCAO_MIN min (PIN)")
        if (estado != "normal") parar("desarmado")
    }

    /** Fim da manutenção antes da hora (botão na área do responsável). */
    fun encerrarManutencao() { prefs.edit().remove("manutencao_ate").apply(); if (!naTomada() && armada()) saiuDaTomada() }

    /** Teste pela área do responsável: alarme completo (sirene, gravação e aviso); desarma com o PIN. */
    fun testar() { disparar("teste") }

    private fun parar(fase: String) {
        vigiar(false)
        sirene(false)
        mudar(fase, motivo)
    }

    fun estadoJson(): JSONObject = JSONObject().put("estado", estado).put("motivo", motivo)
        .put("ligada", ligada).put("armada", armada()).put("manutencao_ate", manutencaoAte)

    @Suppress("DEPRECATION")
    private fun acordarTela() {
        try {
            val pm = app.getSystemService(Context.POWER_SERVICE) as PowerManager
            pm.newWakeLock(PowerManager.FULL_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP or PowerManager.ON_AFTER_RELEASE, "pagnow:trava").acquire(15_000)
        } catch (_: Throwable) {}
    }

    // ---------- sirene ----------
    @Volatile private var tocando = false
    private var fimSirene = 0L

    private fun sirene(ligar: Boolean) {
        volumeTravado(ligar)
        if (!ligar) { tocando = false; return }
        fimSirene = SystemClock.elapsedRealtime() + SIRENE_MS
        if (tocando) return
        tocando = true
        Thread {
            val taxa = 22050
            val am = app.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            var t: AudioTrack? = null
            try {
                val tam = AudioTrack.getMinBufferSize(taxa, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT).coerceAtLeast(4096)
                t = AudioTrack.Builder()
                    .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                    .setAudioFormat(AudioFormat.Builder().setSampleRate(taxa).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setBufferSizeInBytes(tam).setTransferMode(AudioTrack.MODE_STREAM).build()
                t.play()
                val bloco = ShortArray(taxa / 10)
                var fase = 0.0; var n = 0L; var ultVol = 0L
                while (tocando && SystemClock.elapsedRealtime() < fimSirene) {
                    // volume no máximo o tempo todo (quem pegar não consegue abaixar)
                    val agora = SystemClock.elapsedRealtime()
                    if (agora - ultVol > 700) { ultVol = agora; volumeMax(am) }
                    for (k in bloco.indices) {
                        // sirene "sobe e desce" de 650 a 1600 Hz a cada 0,9 s
                        val ciclo = (n % (taxa * 9 / 10)).toDouble() / (taxa * 9 / 10)
                        val freq = 650 + 950 * (if (ciclo < 0.5) ciclo * 2 else (1 - ciclo) * 2)
                        fase += 2 * PI * freq / taxa
                        if (fase > 2 * PI) fase -= 2 * PI
                        val s = sin(fase)
                        bloco[k] = ((if (s >= 0) 0.9 else -0.9) * 0.55 * Short.MAX_VALUE + 0.45 * s * Short.MAX_VALUE).toInt().coerceIn(-32767, 32767).toShort()
                        n++
                    }
                    t.write(bloco, 0, bloco.size)
                }
            } catch (e: Throwable) { Diag.log("trava: sirene falhou: ${e.message}") }
            try { t?.stop(); t?.release() } catch (_: Throwable) {}
            tocando = false
            ui.post { volumeTravado(false) }
        }.start()
    }

    private fun volumeMax(am: AudioManager) {
        for (s in intArrayOf(AudioManager.STREAM_ALARM, AudioManager.STREAM_MUSIC)) {
            try { am.setStreamVolume(s, am.getStreamMaxVolume(s), 0) } catch (_: Throwable) {}
        }
    }

    /** Com proteção total, bloqueia os botões de volume durante o alarme. */
    private fun volumeTravado(sim: Boolean) {
        if (!Quiosque.protecaoTotal()) return
        try {
            val d = app.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            if (sim) d.addUserRestriction(Quiosque.admin, UserManager.DISALLOW_ADJUST_VOLUME)
            else d.clearUserRestriction(Quiosque.admin, UserManager.DISALLOW_ADJUST_VOLUME)
        } catch (_: Throwable) {}
    }
}
