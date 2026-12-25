package br.com.beep.caixa

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.admin.DevicePolicyManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import java.util.Calendar

/**
 * Reinício automático de madrugada (pedido de Tom 17/12): a cada 3 dias, entre 2h e 3h (minuto sorteado por tablet) no horário do tablet, o caixa
 * começa do zero para não ficar lento depois de muitos dias ligado.
 *
 * - Só reinicia com o caixa parado (tela de espera, carrinho vazio, sem cobrança na maquininha, sem alarme
 *   antifurto). Se tiver gente comprando, tenta de novo a cada 5 min até as 4h; se não der, fica para a noite seguinte.
 * - Tablet com proteção total e sem PIN do Android: reinicia o tablet inteiro. Ele volta sozinho no caixa
 *   (o PagNow é a tela inicial e o administrador do aparelho, e a tela de bloqueio fica desligada).
 * - Nos demais (proteção básica ou com PIN do Android): reinicia o caixa dentro do app, sem desligar o tablet.
 *   O motor da página (WebView, onde fica quase toda a memória presa) é fechado e aberto de novo, a página é
 *   carregada do zero e o tablet nunca sai do caixa nem da fixação do quiosque. Desligar o tablet nesses casos
 *   não é seguro: com PIN do Android, nenhum app abre depois de reiniciar até alguém digitar o PIN.
 */
object Reinicio {
    private const val PREFS = "pagnow_reinicio"
    const val ACAO = "br.com.beep.caixa.REINICIO"
    /** A cada quantos dias. */
    const val DIAS = 3
    const val HORA = 2
    /** Até que horas ainda tenta, se o caixa estiver ocupado às 2h. */
    private const val HORA_LIMITE = 4
    private const val NOVA_TENTATIVA_MS = 5 * 60_000L
    private const val COD = 11

    private lateinit var app: Context
    private val prefs get() = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** O caixa na tela responde aqui: confere se está parado e reinicia. null = caixa fora da tela. */
    @Volatile var caixa: ((motivo: String) -> Unit)? = null

    fun iniciar(ctx: Context) {
        app = ctx.applicationContext
        // conta os 3 dias a partir da primeira vez que o app abre com esta função
        if (prefs.getLong("ultimo_dia", 0L) == 0L) prefs.edit().putLong("ultimo_dia", diaDeHoje()).apply()
        agendar()
    }

    /** Dia (contado desde 1970) no fuso do tablet. Às 2h ainda é "hoje". */
    private fun diaDeHoje(): Long {
        val c = Calendar.getInstance()
        return (c.timeInMillis + c.get(Calendar.ZONE_OFFSET) + c.get(Calendar.DST_OFFSET)) / 86_400_000L
    }

    private fun diasDesdeUltimo() = diaDeHoje() - prefs.getLong("ultimo_dia", diaDeHoje())

    /**
     * Minuto deste tablet entre 2h00 e 2h59: sorteado uma vez e guardado. Assim os caixas de todas as lojas
     * não religam no mesmo instante e não pedem tudo ao servidor juntos.
     */
    private fun minutoDoTablet(): Int {
        val m = prefs.getInt("minuto", -1)
        if (m in 0..59) return m
        return (0..59).random().also { prefs.edit().putInt("minuto", it).apply() }
    }

    /** Marca o alarme para a próxima madrugada, no minuto deste tablet. Ao tocar, confere se já passaram 3 dias. */
    fun agendar() {
        val c = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, HORA); set(Calendar.MINUTE, minutoDoTablet()); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= System.currentTimeMillis()) add(Calendar.DAY_OF_YEAR, 1)
        }
        alarme(c.timeInMillis)
    }

    private fun intencao(): PendingIntent = PendingIntent.getBroadcast(app, COD,
        Intent(app, ReinicioReceiver::class.java).setAction(ACAO), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun alarme(quando: Long) {
        try {
            val am = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val podeExato = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
            if (podeExato && Build.VERSION.SDK_INT >= 23) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, intencao())
            else if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, intencao())
            else am.set(AlarmManager.RTC_WAKEUP, quando, intencao())
        } catch (e: Throwable) { Diag.log("reinício: alarme falhou: ${e.message}") }
    }

    private fun dentroDoHorario(): Boolean {
        val h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        return h in HORA until HORA_LIMITE
    }

    /** O alarme tocou. */
    fun alarmeTocou() {
        val dias = diasDesdeUltimo()
        if (dias < DIAS || !dentroDoHorario()) { agendar(); return }
        val c = caixa
        if (c == null) {
            // caixa fora da tela (área do responsável, maquininha, app fechado): não mexe agora, tenta daqui a pouco
            Diag.log("reinício: caixa fora da tela, tento de novo em 5 min")
            tentarDeNovo(); return
        }
        c("programado (${dias} dias)")
    }

    /** O caixa estava ocupado: tenta de novo em 5 min, se ainda der tempo; senão fica para a próxima noite. */
    fun tentarDeNovo() {
        val em = System.currentTimeMillis() + NOVA_TENTATIVA_MS
        val limite = Calendar.getInstance().apply { set(Calendar.HOUR_OF_DAY, HORA_LIMITE); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0) }.timeInMillis
        if (em < limite) alarme(em) else { Diag.log("reinício: caixa ocupado até as ${HORA_LIMITE}h, fica para amanhã"); agendar() }
    }

    /** Proteção total e sem PIN do Android: dá para desligar e ligar o tablet com a garantia de voltar no caixa. */
    fun podeReiniciarTablet(): Boolean = Build.VERSION.SDK_INT >= 24 && Quiosque.ligado && Quiosque.protecaoTotal() && !Quiosque.temPinAndroid()

    /** Registra o reinício (antes de fazer, para não repetir se o tablet desligar no meio) e marca a próxima. */
    fun registrar(tipo: String) {
        prefs.edit().putLong("ultimo_dia", diaDeHoje()).putLong("ultimo_em", System.currentTimeMillis()).putString("ultimo_tipo", tipo).apply()
        agendar()
    }

    /** Reinicia o tablet inteiro (só com proteção total). Devolve false se o Android recusou. */
    fun reiniciarTablet(): Boolean = try {
        if (Build.VERSION.SDK_INT < 24) false
        else { (app.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager).reboot(Quiosque.admin); true }
    } catch (e: Throwable) { Diag.log("reinício: tablet não reiniciou (${e.message}), reiniciando só o caixa"); false }

    val ultimoEm get() = prefs.getLong("ultimo_em", 0L)
    val ultimoTipo: String? get() = prefs.getString("ultimo_tipo", null)
}

/** Alarme da madrugada (e o religar do tablet, que apaga os alarmes do Android). */
class ReinicioReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        Reinicio.iniciar(ctx)
        if (intent.action == Reinicio.ACAO) Reinicio.alarmeTocou()
    }
}
