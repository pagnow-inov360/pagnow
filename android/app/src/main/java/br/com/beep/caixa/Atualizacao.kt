package br.com.beep.caixa

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Atualiza o app pelo próprio tablet: confere a versão publicada, baixa o APK e instala.
 * - Tablet com proteção total (PagNow é o dono do aparelho): instala sozinho, sem tocar em nada.
 * - Demais tablets: o Android mostra a tela "Instalar" uma vez e alguém toca. Em Android 12+ o
 *   PagNow pede para instalar sem pergunta; se o Android aceitar, também vai direto.
 * Depois de instalar, o Android fecha o app e o caixa abre de novo sozinho (MY_PACKAGE_REPLACED).
 */
object Atualizacao {
    private const val BASE = "https://github.com/pagnow-inov360/pagnow/releases/download/android-teste/"
    private const val URL_VERSAO = BASE + "versao.json"
    private const val URL_APK = BASE + "pagnow.apk"
    const val ACAO_RESULTADO = "br.com.beep.caixa.ATUALIZACAO"

    data class Publicada(val nome: String, val codigo: Int)

    private val fila = Executors.newSingleThreadExecutor()
    private val ui = Handler(Looper.getMainLooper())
    @Volatile var ocupado = false; private set
    /** Recado do resultado da instalação (falha ou "toque em Instalar"); a tela aberta mostra. */
    var aoResultado: ((ok: Boolean, msg: String) -> Unit)? = null

    val codigoAtual: Int get() = BuildConfig.VERSION_CODE
    val nomeAtual: String get() = BuildConfig.VERSION_NAME

    private fun abrir(url: String, tempo: Int = 15_000): HttpURLConnection {
        var u = URL(url)
        // o GitHub manda para outro endereço (onde o arquivo fica guardado): segue até 5 vezes
        repeat(5) {
            val c = u.openConnection() as HttpURLConnection
            c.connectTimeout = tempo; c.readTimeout = tempo
            c.instanceFollowRedirects = false
            c.setRequestProperty("Cache-Control", "no-cache")
            val st = c.responseCode
            if (st in 300..399) { val prox = c.getHeaderField("Location"); c.disconnect(); u = URL(u, prox); if (u.protocol != "https") throw Exception("endereço inseguro"); return@repeat }
            if (st != 200) { c.disconnect(); throw Exception("servidor respondeu $st") }
            return c
        }
        throw Exception("muitos redirecionamentos")
    }

    /** Versão publicada (null = sem internet ou ainda não publicada). Chama de volta na tela principal. */
    fun conferir(volta: (Publicada?, String?) -> Unit) {
        fila.execute {
            val r = try {
                val c = abrir(URL_VERSAO)
                val j = JSONObject(c.inputStream.bufferedReader().use { it.readText() }); c.disconnect()
                Publicada(j.optString("versao"), j.optInt("codigo")) to null
            } catch (e: Throwable) { null to (e.message ?: "erro") }
            ui.post { volta(r.first, r.second) }
        }
    }

    /** Baixa e instala. progresso: 0..100 (ou -1 sem tamanho conhecido). fim: erro em texto simples, ou null se mandou instalar. */
    fun instalar(ctx: Context, progresso: (Int) -> Unit, fim: (String?) -> Unit) {
        if (ocupado) return
        ocupado = true
        val app = ctx.applicationContext
        // atualização pelo botão do tablet: deixa de ser "pedida pelo Painel" (a tela "Instalar" pode abrir)
        automatica = false
        if (p(app).getString("auto_estado", "") == "instalando") marcarAuto(app, "atualizando pelo botão do tablet")
        fila.execute {
            val erro = try { baixarEInstalar(app) { p -> ui.post { progresso(p) } }; null }
            catch (e: Throwable) { Diag.log("atualização: falhou: ${e.message}"); e.message ?: "erro desconhecido" }
            ocupado = false
            ui.post { fim(erro) }
        }
    }

    private fun baixarEInstalar(app: Context, progresso: (Int) -> Unit) = entregar(app, baixar(app, progresso))

    /** Baixa o APK publicado e confere: é o PagNow e é mais novo que o instalado. */
    private fun baixar(app: Context, progresso: (Int) -> Unit): File {
        val arq = File(app.cacheDir, "atualizacao.apk")
        arq.delete()
        val c = abrir(URL_APK, 30_000)
        val total = c.contentLengthLong
        c.inputStream.use { ent ->
            arq.outputStream().use { sai ->
                val buf = ByteArray(64 * 1024); var lido = 0L; var ultimo = -2
                while (true) {
                    val n = ent.read(buf); if (n < 0) break
                    sai.write(buf, 0, n); lido += n
                    val p = if (total > 0) (lido * 100 / total).toInt() else -1
                    if (p != ultimo) { ultimo = p; progresso(p) }
                }
            }
        }
        c.disconnect()
        val info = app.packageManager.getPackageArchiveInfo(arq.path, 0) ?: throw Exception("o arquivo baixado veio incompleto. Tente de novo.")
        if (info.packageName != app.packageName) throw Exception("o arquivo baixado não é o PagNow")
        @Suppress("DEPRECATION") val novo = if (Build.VERSION.SDK_INT >= 28) info.longVersionCode.toInt() else info.versionCode
        if (novo <= codigoAtual) throw Exception("este tablet já está com a versão mais nova")
        Diag.log("atualização: baixada ${info.versionName} (atual $nomeAtual)")
        return arq
    }

    /** Entrega o APK baixado ao Android para instalar. */
    private fun entregar(app: Context, arq: File) {
        Diag.log("atualização: instalando (atual $nomeAtual)")
        val pi = app.packageManager.packageInstaller
        val par = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(app.packageName)
            setSize(arq.length())
            if (Build.VERSION.SDK_INT >= 31) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }
        val id = pi.createSession(par)
        pi.openSession(id).use { s ->
            s.openWrite("pagnow.apk", 0, arq.length()).use { sai -> arq.inputStream().use { it.copyTo(sai) }; s.fsync(sai) }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
            val volta = PendingIntent.getBroadcast(app, 41, Intent(app, AtualizacaoReceiver::class.java).setAction(ACAO_RESULTADO), flags)
            app.getSharedPreferences("atualizacao", Context.MODE_PRIVATE).edit().putLong("pediu", System.currentTimeMillis()).apply()
            s.commit(volta.intentSender)
        }
    }

    // ---------------------------------------------------------------- pedida pelo Painel
    /**
     * Painel › Caixas › Atualizar app: o caixa recebe a versão pedida no sinal (30 s) e chama aqui.
     * Só com o caixa parado (sem compra, sem maquininha cobrando, trava sem alarme): baixa, confere de novo que
     * continua parado e instala. Sem toque nenhum com proteção total, e no Android 12+ quando o próprio PagNow já
     * instalou a versão anterior. Se o Android exigir o toque em "Instalar", o caixa NÃO abre essa tela sozinho
     * (deixaria a loja sem caixa): só avisa o Painel, e alguém atualiza pela Administração.
     */
    @Volatile var automatica = false; private set
    /** Pergunta à tela do caixa se está parado (MainActivity preenche). */
    var parado: (((Boolean) -> Unit) -> Unit)? = null

    private fun p(ctx: Context) = ctx.getSharedPreferences("atualizacao", Context.MODE_PRIVATE)

    fun pedidaPeloPainel(ctx: Context, alvo: Int) {
        val app = ctx.applicationContext
        if (alvo <= codigoAtual || ocupado) return
        val pr = p(app)
        val espera = pr.getLong("auto_espera", 0)
        if (pr.getInt("auto_alvo", 0) == alvo && System.currentTimeMillis() < espera) return
        pr.edit().putInt("auto_alvo", alvo).apply()
        val tentarEm = { min: Int -> pr.edit().putLong("auto_espera", System.currentTimeMillis() + min * 60_000L).apply() }
        // Android 11 ou anterior sem proteção total: sempre pede o toque. Nem baixa.
        if (!Quiosque.protecaoTotal() && (Build.VERSION.SDK_INT < 31 || precisaLiberarOrigem(app))) {
            marcarAuto(app, if (Build.VERSION.SDK_INT < 31) "falta tocar: este Android só instala com toque em Instalar (Administração › Atualizar o app)"
                            else "falta tocar: na 1ª vez o Android pede permitir instalar pelo PagNow (Administração › Atualizar o app)")
            tentarEm(360); return
        }
        val perguntar = parado ?: return
        perguntar { livre ->
            if (!livre || ocupado) { tentarEm(2); return@perguntar }
            tentarEm(30)
            ocupado = true
            // confere a versão publicada antes de baixar (o arquivo de versão é pequeno; o app tem ~25 MB)
            conferir { pub, erro ->
                if (pub == null || pub.codigo <= codigoAtual) {
                    ocupado = false
                    marcarAuto(app, if (pub == null) "sem resposta do servidor de versões (${erro ?: "internet"})" else "a versão pedida ainda não foi publicada", if (pub == null) 15 else 60)
                    return@conferir
                }
                baixarAuto(app)
            }
        }
    }

    private fun baixarAuto(app: Context) {
        automatica = true
        marcarAuto(app, "baixando")
        fila.execute {
            val arq = try { baixar(app) {} } catch (e: Throwable) {
                ocupado = false; automatica = false
                Diag.log("atualização pelo Painel: não baixou: ${e.message}")
                marcarAuto(app, "falhou: ${e.message ?: "erro"}"); null
            } ?: return@execute
            ui.post { confirmarEInstalar(app, arq, 0) }
        }
    }

    /** Baixado: instala só se o caixa continuar parado. Espera até 20 min (confere a cada 30 s). */
    private fun confirmarEInstalar(app: Context, arq: File, vez: Int) {
        val perguntar = parado
        if (perguntar == null) { ocupado = false; automatica = false; marcarAuto(app, "aguardando o caixa abrir"); return }
        perguntar { livre ->
            if (!livre) {
                if (vez >= 40) { ocupado = false; automatica = false; marcarAuto(app, "caixa em uso, tenta de novo em 30 min"); return@perguntar }
                ui.postDelayed({ confirmarEInstalar(app, arq, vez + 1) }, 30_000); return@perguntar
            }
            marcarAuto(app, "instalando")
            fila.execute {
                try { entregar(app, arq) } catch (e: Throwable) {
                    Diag.log("atualização pelo Painel: falhou: ${e.message}"); marcarAuto(app, "falhou: ${e.message ?: "erro"}")
                }
                ocupado = false
            }
        }
    }

    /** esperaMin: só tenta de novo depois desse tempo (ex.: o Android pediu toque → 6 h). */
    fun marcarAuto(ctx: Context, t: String, esperaMin: Int = 0) {
        val e = p(ctx).edit().putString("auto_estado", t.take(110)).putLong("auto_em", System.currentTimeMillis())
        if (esperaMin > 0) e.putLong("auto_espera", System.currentTimeMillis() + esperaMin * 60_000L)
        e.apply()
    }
    fun fimAutomatica() { automatica = false }

    /** Situação da atualização pedida pelo Painel, para o caixa contar ao Painel ("" quando já está na versão pedida). */
    fun estadoAuto(ctx: Context): String {
        val pr = p(ctx)
        if (pr.getInt("auto_alvo", 0) <= codigoAtual) return ""
        return pr.getString("auto_estado", "") ?: ""
    }

    /** A instalação em curso foi pedida pelo Painel (o recibo do Android não abre a tela "Instalar" por cima do caixa). */
    fun automaticaRecente(ctx: Context): Boolean = automatica ||
        (p(ctx).getString("auto_estado", "") == "instalando" && System.currentTimeMillis() - p(ctx).getLong("auto_em", 0) < 10 * 60_000L)

    /** Tablet sem proteção total: o Android pode pedir para liberar "instalar apps desta origem" uma vez. */
    fun precisaLiberarOrigem(ctx: Context): Boolean =
        Build.VERSION.SDK_INT >= 26 && !Quiosque.protecaoTotal() && !ctx.packageManager.canRequestPackageInstalls()

    /** Atualização pedida por nós há menos de 10 min: depois de instalar, o caixa abre de novo mesmo com o quiosque desligado. */
    fun pedidaAgora(ctx: Context): Boolean =
        System.currentTimeMillis() - ctx.getSharedPreferences("atualizacao", Context.MODE_PRIVATE).getLong("pediu", 0) < 10 * 60_000L

    /** Versão da tela do caixa (cache do service worker), informada pela página. */
    fun guardarTela(ctx: Context, v: String) {
        val p = ctx.getSharedPreferences("atualizacao", Context.MODE_PRIVATE)
        if (p.getString("tela", null) != v) p.edit().putString("tela", v.take(30)).apply()
    }
    fun telaVersao(ctx: Context): String? = ctx.getSharedPreferences("atualizacao", Context.MODE_PRIVATE).getString("tela", null)

    fun avisar(ok: Boolean, msg: String) { ui.post { aoResultado?.invoke(ok, msg) } }
}

/** Resposta do Android à instalação. */
class AtualizacaoReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val st = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        when (st) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> if (Atualizacao.automaticaRecente(ctx)) {
                // pedida pelo Painel: não abre a tela do Android por cima do caixa (a loja ficaria sem caixa)
                Diag.log("atualização pelo Painel: Android pediu confirmação, avisando o Painel")
                Atualizacao.fimAutomatica()
                Atualizacao.marcarAuto(ctx, "falta tocar: o Android pediu confirmação (Administração › Atualizar o app)", 360)
            } else {
                // o Android quer que alguém toque em "Instalar": abre a tela dele por cima do caixa
                @Suppress("DEPRECATION") val pedir = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                Diag.log("atualização: Android pediu confirmação")
                if (pedir != null) try { ctx.startActivity(pedir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Throwable) { Diag.log("atualização: não abriu a confirmação: ${e.message}") }
                Atualizacao.avisar(true, "Toque em \"Instalar\" na tela do Android.")
            }
            PackageInstaller.STATUS_SUCCESS -> { Diag.log("atualização: instalada"); Atualizacao.marcarAuto(ctx, "instalada") }
            else -> {
                val m = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: ""
                Diag.log("atualização: Android recusou ($st) $m")
                if (Atualizacao.automaticaRecente(ctx)) { Atualizacao.fimAutomatica(); Atualizacao.marcarAuto(ctx, "falhou: Android recusou (${m.ifBlank { "código $st" }})") }
                Atualizacao.avisar(false, when (st) {
                    PackageInstaller.STATUS_FAILURE_ABORTED -> "A instalação foi cancelada."
                    PackageInstaller.STATUS_FAILURE_STORAGE -> "Falta espaço no tablet para instalar."
                    PackageInstaller.STATUS_FAILURE_CONFLICT, PackageInstaller.STATUS_FAILURE_INCOMPATIBLE ->
                        "O Android não aceitou instalar por cima. Desinstale o PagNow e instale de novo pelo link."
                    PackageInstaller.STATUS_FAILURE_BLOCKED -> "O Android bloqueou a instalação neste tablet."
                    else -> "O Android não instalou (${m.ifBlank { "código $st" }})."
                })
            }
        }
    }
}
