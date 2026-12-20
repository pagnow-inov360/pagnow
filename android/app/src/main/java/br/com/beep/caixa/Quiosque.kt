package br.com.beep.caixa

import android.app.Activity
import android.app.ActivityManager
import android.app.AlarmManager
import android.app.KeyguardManager
import android.app.PendingIntent
import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.app.admin.SystemUpdatePolicy
import android.Manifest
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.view.WindowManager
import android.view.View
import android.view.Gravity
import android.graphics.PixelFormat
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.os.UserManager
import android.provider.Settings
import org.json.JSONObject
import java.security.MessageDigest

/**
 * Modo quiosque: o tablet fica preso no PagNow.
 *
 * Dois níveis, conforme o tablet foi preparado:
 * - Proteção total (o PagNow é o "administrador do aparelho", ver AdminQuiosque): trava sem aviso,
 *   esconde a barra do Android, tira a tela de bloqueio, vira a tela inicial do tablet e mantém a tela
 *   ligada na tomada. Ninguém sai sem o PIN.
 * - Proteção básica (tablet comum): o Android "fixa" o app (pede confirmação uma vez) e o PagNow vira a
 *   tela inicial. Serve para teste; um cliente esperto consegue sair segurando Voltar + Recentes.
 *
 * A configuração fica guardada no próprio tablet (vale sem internet). O Painel pode mandar outra; ela é
 * aplicada quando o caixa recebe o catálogo e só se for mais nova que a última aplicada.
 */
object Quiosque {
    private const val PREFS = "pagnow_quiosque"
    const val PAGINA_CAIXA = "caixa"
    const val PAGINA_VENDEDOR = "vendedor"
    private const val BASE = "https://app.pagnow.com.br/"
    const val PAUSA_MIN = 5
    /** Quiosque desligado no tablet ou PagNow fora da tela: volta sozinho depois deste tempo. */
    const val VOLTA_MIN = 5
    private const val MAX_ERROS = 5
    private const val ESPERA_ERROS_MS = 60_000L

    private lateinit var app: Context
    private val ui = Handler(Looper.getMainLooper())
    private val prefs get() = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun iniciar(ctx: Context) { app = ctx.applicationContext }

    val ligado get() = prefs.getBoolean("ligado", false)
    val temPin get() = !prefs.getString("pin", null).isNullOrEmpty()
    val pagina get() = prefs.getString("pagina", PAGINA_CAIXA) ?: PAGINA_CAIXA
    val url get() = if (pagina == PAGINA_VENDEDOR) BASE + "vendedor/" else BASE
    /** Data (texto ISO) da última configuração vinda do Painel, ou null se foi feita no tablet. */
    val doPainelEm: String? get() = prefs.getString("painel_em", null)

    val admin get() = ComponentName(app, AdminQuiosque::class.java)
    private val inicio get() = ComponentName(app, "br.com.beep.caixa.Inicio")
    private val dpm get() = app.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager

    /** O PagNow é o administrador do aparelho? (proteção total) */
    fun protecaoTotal(): Boolean = try { dpm.isDeviceOwnerApp(app.packageName) } catch (e: Throwable) { false }

    /** A pausa é contada no relógio desde que o tablet ligou; ao religar, o InicioReceiver encerra a pausa. */
    fun emPausa(): Boolean = SystemClock.elapsedRealtime() < prefs.getLong("pausa_ate", 0L)

    // ---------- PIN ----------
    private fun sha256(t: String) = MessageDigest.getInstance("SHA-256").digest(t.toByteArray()).joinToString("") { "%02x".format(it) }
    /** Mesmo cálculo do Painel: sha256("pagnow-quiosque:" + sal + ":" + pin). O sal é o id do caixa no Painel, ou "local". */
    private fun hashPin(pin: String, sal: String) = sha256("pagnow-quiosque:$sal:$pin")

    fun definirPin(pin: String) {
        prefs.edit().putString("sal", "local").putString("pin", hashPin(pin, "local")).apply()
    }

    /** Milissegundos que ainda faltam de espera por erros seguidos (0 = pode tentar). */
    fun esperaRestante(): Long {
        val ate = prefs.getLong("erro_ate", 0L)
        val falta = ate - System.currentTimeMillis()
        return if (falta > ESPERA_ERROS_MS) 0L else falta.coerceAtLeast(0L)
    }

    fun conferirPin(pin: String): Boolean {
        if (esperaRestante() > 0) return false
        val sal = prefs.getString("sal", "local") ?: "local"
        val ok = prefs.getString("pin", null) == hashPin(pin, sal)
        if (ok) prefs.edit().putInt("erros", 0).apply()
        else {
            val n = prefs.getInt("erros", 0) + 1
            val e = prefs.edit().putInt("erros", if (n >= MAX_ERROS) 0 else n)
            if (n >= MAX_ERROS) e.putLong("erro_ate", System.currentTimeMillis() + ESPERA_ERROS_MS)
            e.apply()
            Diag.log("quiosque: PIN errado ($n)")
        }
        return ok
    }

    // ---------- configuração ----------
    fun definirPagina(p: String) { prefs.edit().putString("pagina", if (p == PAGINA_VENDEDOR) PAGINA_VENDEDOR else PAGINA_CAIXA).apply() }

    fun ligar() {
        if (!temPin) return
        prefs.edit().putBoolean("ligado", true).apply()
        encerrarPausa()
        cancelarReligar()
        Diag.log("quiosque: ligado (${if (protecaoTotal()) "total" else "básica"})")
        // quem trava é o caixa, quando volta para a frente (MainActivity.onResume)
        habilitarInicio(true)
    }

    /**
     * Desliga o quiosque. Pelo tablet (com PIN), é temporário: depois de VOLTA_MIN minutos ele liga de novo
     * sozinho, mesmo com o tablet ligado o tempo todo. Só fica desligado de vez quando o Painel manda
     * desligar ou quando o tablet é liberado (definitivo = true).
     */
    fun desligar(a: Activity, definitivo: Boolean = false) {
        prefs.edit().putBoolean("ligado", false).apply()
        encerrarPausa()
        soltar(a)
        if (definitivo || !temPin) { cancelarReligar(); Diag.log("quiosque: desligado") }
        else {
            val fim = System.currentTimeMillis() + VOLTA_MIN * 60_000L
            prefs.edit().putLong("religar_em", fim).apply()
            alarme(AlarmManager.RTC_WAKEUP, fim + 500, RELIGAR, 8)
            ui.postDelayed({ religarSeHora() }, VOLTA_MIN * 60_000L + 1_000)
            Diag.log("quiosque: desligado no tablet, liga de novo sozinho em $VOLTA_MIN min")
        }
    }

    /** Hora marcada para o quiosque ligar de novo sozinho (0 = nenhuma). */
    val religarEm get() = prefs.getLong("religar_em", 0L)

    /** Se já passou a hora marcada, liga o quiosque de novo e traz o caixa para a frente. Devolve true se ligou. */
    fun religarSeHora(forcar: Boolean = false): Boolean {
        val em = religarEm
        if (em == 0L || (!forcar && System.currentTimeMillis() < em)) return false
        cancelarReligar()
        if (ligado || !temPin) return false
        ligar()
        Diag.log("quiosque: ligado de novo sozinho ($VOLTA_MIN min depois de desligado)")
        voltarParaFrente()
        return true
    }

    private fun cancelarReligar() {
        prefs.edit().remove("religar_em").apply()
        cancelarAlarme(RELIGAR, 8)
    }

    // ---------- PagNow fora da tela ----------
    /** O caixa saiu da tela (botão Início, outro app, app fechado): com o quiosque ligado, volta sozinho em 1 min. */
    fun saiuDaTela() {
        if (!ligado || emPausa()) return
        alarme(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + VIGIA_MS, VOLTAR, 9, exato = true)
    }
    /** O caixa voltou para a frente: não precisa mais trazer de volta. */
    fun voltouATela() = cancelarAlarme(VOLTAR, 9)

    /**
     * Vigia: enquanto o caixa está na tela, empurra para a frente (a cada 20 s) um alarme que o traz de volta.
     * Se o app for fechado sem aviso (o Android mata o app quando atualiza o "Android System WebView",
     * falta de memória), ninguém renova o alarme e o caixa volta sozinho em até 1 minuto,
     * por cima da tela de bloqueio.
     */
    /** Tempo para o caixa voltar sozinho (pedido de Tom 09/12: 1 minuto). O vigia renova a cada RENOVA_MS. */
    const val VIGIA_MS = 60_000L
    const val RENOVA_MS = 20_000L
    fun vigiar() {
        if (!ligado || emPausa()) return
        alarme(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + VIGIA_MS, VOLTAR, 9, exato = true)
    }

    /** Tablet Android Go (ex.: Positivo Vision Tab 7): o Android Go não tem a chave "sobrepor a outros apps". */
    fun androidGo(): Boolean = try { (app.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).isLowRamDevice } catch (_: Throwable) { false }

    /** Neste tablet a chave "sobrepor a outros apps" não existe (Android Go): quem traz o caixa de volta é o app de início. */
    fun semSobreposicao(): Boolean = androidGo() && Build.VERSION.SDK_INT >= 29 && !Settings.canDrawOverlays(app)

    /** O fabricante deixou o recurso de "administrador do aparelho" no Android? Sem ele não há proteção total. */
    fun aceitaTotal(): Boolean = try { app.packageManager.hasSystemFeature(PackageManager.FEATURE_DEVICE_ADMIN) } catch (_: Throwable) { false }

    /**
     * Proteção total: o que o dono do aparelho pode deixar pronto sozinho, sem ninguém tocar.
     * - Permissões do caixa (câmera, microfone, Bluetooth) liberadas sem janela de pergunta.
     * - Atualização do Android só de madrugada (2h às 5h): o tablet não reinicia no meio do dia.
     * Roda uma vez por abertura do app; se o Android recusar algo, fica no registro e o resto segue.
     */
    @Volatile private var donoAjustado = false
    fun ajustarDono() {
        if (donoAjustado || !protecaoTotal()) return
        donoAjustado = true
        val d = dpm; val c = admin
        val perms = mutableListOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO, Manifest.permission.READ_PHONE_STATE)
        if (Build.VERSION.SDK_INT >= 31) { perms += Manifest.permission.BLUETOOTH_CONNECT; perms += Manifest.permission.BLUETOOTH_SCAN }
        else perms += Manifest.permission.ACCESS_FINE_LOCATION
        if (Build.VERSION.SDK_INT >= 33) perms += Manifest.permission.READ_MEDIA_AUDIO
        val recusadas = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= 23) for (p in perms) {
            val ok = try {
                app.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED ||
                    d.setPermissionGrantState(c, app.packageName, p, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED)
            } catch (_: Throwable) { false }
            if (!ok) recusadas += p.substringAfterLast('.')
        }
        try { if (Build.VERSION.SDK_INT >= 23) d.setSystemUpdatePolicy(c, SystemUpdatePolicy.createWindowedInstallPolicy(120, 300)) }
        catch (e: Throwable) { recusadas += "atualização do Android de madrugada" }
        Diag.log("proteção total: ajustes do dono aplicados${if (recusadas.isEmpty()) "" else " (o Android recusou: ${recusadas.joinToString()})"}")
    }

    /** O Android deixa o app abrir sozinho (vindo de um alarme) só com proteção total ou com a permissão "sobrepor a outros apps". */
    fun podeAbrirSozinho(): Boolean = protecaoTotal() || (Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(app))

    /** O tablet tem PIN/senha/padrão do Android. Depois de reiniciar, nenhum app abre até alguém digitar. */
    fun temPinAndroid(): Boolean = try {
        Build.VERSION.SDK_INT >= 23 && (app.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isDeviceSecure
    } catch (_: Throwable) { false }

    /** O PagNow é o app de início do tablet? Se o Android fechar o app, ele mesmo reabre a tela inicial, que é o caixa. */
    fun inicioPadrao(): Boolean = try {
        val r = app.packageManager.resolveActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY)
        r?.activityInfo?.packageName == app.packageName
    } catch (_: Throwable) { false }

    /** O Android não restringe a bateria do PagNow (não fecha o app em segundo plano). */
    fun bateriaLivre(): Boolean = try {
        Build.VERSION.SDK_INT < 23 || (app.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isIgnoringBatteryOptimizations(app.packageName)
    } catch (_: Throwable) { false }

    /**
     * Ajustes do Android que faltam para o caixa voltar sozinho numa loja sem funcionário (tela "Preparar este tablet").
     * Com proteção total o PagNow já é administrador do aparelho e só o PIN do Android ainda atrapalha.
     */
    fun ajustesFaltando(): List<String> {
        val f = mutableListOf<String>()
        if (temPinAndroid()) f += "pin"
        if (!protecaoTotal()) {
            // Android Go: a chave não existe; o app de início (abaixo) é quem traz o caixa de volta
            if (!podeAbrirSozinho() && !semSobreposicao()) f += "sobrepor"
            if (!inicioPadrao()) f += "inicio"
        }
        if (!bateriaLivre()) f += "bateria"
        return f
    }

    private fun intencao(acao: String, cod: Int): PendingIntent = PendingIntent.getBroadcast(app, cod,
        Intent(app, InicioReceiver::class.java).setAction(acao), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    private fun alarme(tipo: Int, quando: Long, acao: String, cod: Int, exato: Boolean = false) {
        try {
            val am = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            // alarme exato: o Android não adia (o comum pode atrasar alguns minutos)
            val podeExato = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
            if (exato && podeExato && Build.VERSION.SDK_INT >= 23) am.setExactAndAllowWhileIdle(tipo, quando, intencao(acao, cod))
            else if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(tipo, quando, intencao(acao, cod)) else am.set(tipo, quando, intencao(acao, cod))
        }
        catch (e: Throwable) { Diag.log("quiosque: alarme falhou: ${e.message}") }
    }
    private fun cancelarAlarme(acao: String, cod: Int) {
        try { (app.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(intencao(acao, cod)) } catch (_: Throwable) {}
    }

    /**
     * Configuração mandada pelo Painel (via site do caixa): {"ligado":bool,"pin_hash":"…","sal":"…","pagina":"caixa|vendedor","atualizado":"…"}.
     * Devolve true se mudou algo.
     */
    fun aplicarDoPainel(json: String?, a: Activity?): Boolean {
        val o = try { if (json.isNullOrBlank() || json == "null") return false else JSONObject(json) } catch (e: Throwable) { return false }
        val quando = o.optString("atualizado", "")
        if (quando.isEmpty() || quando == prefs.getString("painel_em", null)) return false
        val hash = o.optString("pin_hash", "")
        val sal = o.optString("sal", "")
        val querLigado = o.optBoolean("ligado", false)
        val e = prefs.edit().putString("painel_em", quando)
        if (hash.length == 64 && sal.isNotEmpty()) e.putString("pin", hash).putString("sal", sal)
        o.optString("pagina", "").takeIf { it == PAGINA_CAIXA || it == PAGINA_VENDEDOR }?.let { e.putString("pagina", it) }
        // ligar exige um PIN conhecido, senão ninguém sairia do quiosque
        val podeLigar = querLigado && (hash.length == 64 || temPin)
        e.putBoolean("ligado", podeLigar).remove("pausa_ate").remove("religar_em").apply()
        cancelarAlarme(RELIGAR, 8)
        Diag.log("quiosque: configuração do Painel aplicada (ligado=$podeLigar)")
        if (a != null) { if (podeLigar) garantir(a) else soltar(a) }
        return true
    }

    fun estado(): JSONObject = JSONObject()
        .put("ligado", ligado).put("pin", temPin).put("pagina", pagina)
        .put("protecao", if (protecaoTotal()) "total" else "basica").put("pausa", emPausa())
        .put("religa", religarEm > 0L)
        .put("painel", doPainelEm ?: JSONObject.NULL)
        .put("pin_android", temPinAndroid()).put("abre_sozinho", podeAbrirSozinho())
        .put("inicio_padrao", inicioPadrao()).put("bateria_livre", bateriaLivre())
        .put("go", androidGo()).put("sem_sobrepor", semSobreposicao()).put("aceita_total", aceitaTotal())
        .put("reinicio_em", if (Reinicio.ultimoEm > 0L) Reinicio.ultimoEm else JSONObject.NULL).put("reinicio_tipo", Reinicio.ultimoTipo ?: JSONObject.NULL)

    // ---------- travar e soltar ----------
    /** Chamado sempre que o caixa volta para a frente: se o quiosque está ligado, trava. */
    fun garantir(a: Activity) {
        ajustarDono()
        habilitarInicio(ligado)
        if (!ligado || emPausa()) return
        val total = protecaoTotal()
        if (total) politicas(true)
        if (!travado(a)) {
            try { a.startLockTask() } catch (e: Throwable) { Diag.log("quiosque: não travou: ${e.message}") }
        }
    }

    /** Ajustes do Android por alguns minutos (Wi-Fi, Bluetooth). Volta a travar sozinho. */
    fun pausar(a: Activity) {
        val fim = SystemClock.elapsedRealtime() + PAUSA_MIN * 60_000L
        prefs.edit().putLong("pausa_ate", fim).apply()
        soltar(a, manterInicio = true)
        voltouATela()
        Diag.log("quiosque: pausado por $PAUSA_MIN min")
        // alarme do sistema: traz o caixa de volta mesmo se o app tiver sido fechado durante a pausa
        try {
            val am = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, fim + 500, alarmePausa())
        } catch (_: Throwable) {}
        ui.removeCallbacksAndMessages(null)
        ui.postDelayed({ encerrarPausa(); voltarParaFrente() }, PAUSA_MIN * 60_000L + 500)
    }

    fun encerrarPausa() {
        prefs.edit().remove("pausa_ate").apply()
        try { (app.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(alarmePausa()) } catch (_: Throwable) {}
    }

    private fun alarmePausa(): PendingIntent = PendingIntent.getBroadcast(app, 7,
        Intent(app, InicioReceiver::class.java).setAction(FIM_PAUSA), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    const val FIM_PAUSA = "br.com.beep.caixa.FIM_PAUSA"
    const val RELIGAR = "br.com.beep.caixa.RELIGAR"
    const val VOLTAR = "br.com.beep.caixa.VOLTAR"

    private fun soltar(a: Activity, manterInicio: Boolean = false) {
        if (travado(a)) try { a.stopLockTask() } catch (_: Throwable) {}
        if (protecaoTotal()) politicas(false)
        if (!manterInicio) habilitarInicio(false)
    }

    /** Abre o caixa por cima de tudo (fim da pausa, tablet ligado, app atualizado). */
    fun voltarParaFrente() {
        if (!ligado) return
        // com a permissão de sobreposição, uma janelinha invisível por alguns segundos garante que o Android
        // deixe o caixa abrir por cima da tela inicial (regra nova do Android 15+)
        val janela = janelaInvisivel()
        try {
            app.startActivity(Intent(app, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP))
        } catch (e: Throwable) { Diag.log("quiosque: não abriu o caixa: ${e.message}") }
        if (janela != null) ui.postDelayed({ try { (app.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(janela) } catch (_: Throwable) {} }, 4000)
    }

    private fun janelaInvisivel(): View? {
        if (Build.VERSION.SDK_INT < 26 || protecaoTotal() || !Settings.canDrawOverlays(app)) return null
        return try {
            val v = View(app)
            val lp = WindowManager.LayoutParams(1, 1, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE, PixelFormat.TRANSLUCENT)
            lp.gravity = Gravity.TOP or Gravity.START
            (app.getSystemService(Context.WINDOW_SERVICE) as WindowManager).addView(v, lp)
            v
        } catch (e: Throwable) { Diag.log("quiosque: janela invisível falhou: ${e.message}"); null }
    }

    /** O caixa está na tela agora (MainActivity entre onResume e onPause). */
    @Volatile var naTela = false

    /**
     * Continua tentando: enquanto o caixa não aparecer na tela (o Android pode barrar a abertura, a tela
     * inicial pode ficar por cima depois de ligar), tenta de novo a cada minuto. Para quando o caixa aparece,
     * no quiosque desligado ou na pausa de ajustes.
     */
    fun insistir(emMs: Long = VIGIA_MS) {
        if (!ligado || emPausa()) return
        alarme(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + emMs, VOLTAR, 9, exato = true)
    }

    private fun travado(a: Activity): Boolean {
        val am = a.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        return am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
    }

    /** O PagNow como tela inicial do tablet: o botão Início e o ligar do tablet caem nele. */
    fun habilitarInicio(sim: Boolean) {
        val st = if (sim) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
        try {
            if (app.packageManager.getComponentEnabledSetting(inicio) != st)
                app.packageManager.setComponentEnabledSetting(inicio, st, PackageManager.DONT_KILL_APP)
        } catch (_: Throwable) {}
    }

    /** Só com proteção total (PagNow administrador do aparelho). */
    private fun politicas(travar: Boolean) {
        val d = dpm; val c = admin
        try {
            d.setLockTaskPackages(c, arrayOf(app.packageName))
            if (Build.VERSION.SDK_INT >= 28) d.setLockTaskFeatures(c, DevicePolicyManager.LOCK_TASK_FEATURE_NONE)
            if (Build.VERSION.SDK_INT >= 23) {
                d.setKeyguardDisabled(c, travar)
                d.setStatusBarDisabled(c, travar)
            }
            if (travar) {
                val f = IntentFilter(Intent.ACTION_MAIN).apply { addCategory(Intent.CATEGORY_HOME); addCategory(Intent.CATEGORY_DEFAULT) }
                d.addPersistentPreferredActivity(c, f, inicio)
                d.addUserRestriction(c, UserManager.DISALLOW_SAFE_BOOT)
                // trava antifurto: ninguém zera o tablet pelos Ajustes
                d.addUserRestriction(c, UserManager.DISALLOW_FACTORY_RESET)
                // tela sempre ligada na tomada (1 = carregador, 2 = USB, 4 = sem fio)
                d.setGlobalSetting(c, Settings.Global.STAY_ON_WHILE_PLUGGED_IN, "7")
            } else {
                d.clearPackagePersistentPreferredActivities(c, app.packageName)
                d.clearUserRestriction(c, UserManager.DISALLOW_SAFE_BOOT)
                d.clearUserRestriction(c, UserManager.DISALLOW_FACTORY_RESET)
            }
        } catch (e: Throwable) { Diag.log("quiosque: política falhou: ${e.message}") }
    }

    /**
     * Libera o tablet de vez: tira o PagNow de administrador do aparelho (para desinstalar ou usar o tablet
     * para outra coisa). Para voltar à proteção total é preciso preparar o tablet de novo.
     */
    fun liberarAparelho(a: Activity) {
        desligar(a, definitivo = true)
        try {
            val d = dpm
            if (Build.VERSION.SDK_INT >= 23) { d.setKeyguardDisabled(admin, false); d.setStatusBarDisabled(admin, false) }
            d.setGlobalSetting(admin, Settings.Global.STAY_ON_WHILE_PLUGGED_IN, "0")
            @Suppress("DEPRECATION") d.clearDeviceOwnerApp(app.packageName)
            Diag.log("quiosque: aparelho liberado (administrador removido)")
        } catch (e: Throwable) { Diag.log("quiosque: não liberou: ${e.message}") }
    }
}

/** Recebe o papel de "administrador do aparelho" (proteção total). Não pede nenhuma permissão extra. */
class AdminQuiosque : DeviceAdminReceiver() {
    // virou dono do aparelho (QR do tablet zerado ou arquivo do computador): deixa as permissões e a atualização prontas
    override fun onEnabled(context: Context, intent: Intent) {
        Quiosque.iniciar(context)
        Diag.log("proteção total: PagNow virou administrador do tablet (${if (Quiosque.protecaoTotal()) "dono do aparelho" else "só administrador"})")
        Quiosque.ajustarDono()
    }
}

/** Tablet ligou (ou o app foi atualizado): com o quiosque ligado, abre o caixa sozinho. */
class InicioReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        Quiosque.iniciar(ctx)
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) Diag.log("tablet ligou/reiniciou (quiosque ${if (Quiosque.ligado) "ligado" else "desligado"})")
        if (intent.action == Quiosque.VOLTAR && Quiosque.ligado && !Quiosque.emPausa()) Diag.log("vigia: caixa fora da tela, trazendo de volta (abre sozinho: ${Quiosque.podeAbrirSozinho()})")
        // caixa fora da tela há 5 min: durante a pausa de ajustes não traz de volta (o fim da pausa traz)
        if (intent.action == Quiosque.VOLTAR && Quiosque.emPausa()) return
        if (intent.action != Quiosque.VOLTAR) Quiosque.encerrarPausa()
        // quiosque desligado no tablet: na hora marcada liga de novo; se o tablet reiniciou nesse meio tempo, liga na hora
        if (Quiosque.religarSeHora(forcar = intent.action == Intent.ACTION_BOOT_COMPLETED)) return
        // atualização feita pelo botão do próprio tablet: o caixa volta mesmo com o quiosque desligado
        if (intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            Diag.log("app atualizado para ${BuildConfig.VERSION_NAME}")
            if (!Quiosque.ligado && Atualizacao.pedidaAgora(ctx)) {
                try { ctx.startActivity(Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Throwable) { Diag.log("atualização: não reabriu: ${e.message}") }
                return
            }
        }
        if (intent.action == Quiosque.RELIGAR) return
        if (Quiosque.ligado) {
            if (intent.action == Quiosque.VOLTAR && Quiosque.naTela) return
            Diag.log("quiosque: ${intent.action?.substringAfterLast('.')} → abrindo o caixa")
            Quiosque.voltarParaFrente()
            // confere de novo: se o caixa não aparecer, tenta outra vez (logo depois de ligar, em 20 s)
            Quiosque.insistir(if (intent.action == Intent.ACTION_BOOT_COMPLETED) 20_000L else Quiosque.VIGIA_MS)
        }
    }
}
