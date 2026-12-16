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
        fila.execute {
            val erro = try { baixarEInstalar(app) { p -> ui.post { progresso(p) } }; null }
            catch (e: Throwable) { Diag.log("atualização: falhou: ${e.message}"); e.message ?: "erro desconhecido" }
            ocupado = false
            ui.post { fim(erro) }
        }
    }

    private fun baixarEInstalar(app: Context, progresso: (Int) -> Unit) {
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
        // confere o arquivo antes de entregar ao Android: é o PagNow e é mais novo que o instalado
        val info = app.packageManager.getPackageArchiveInfo(arq.path, 0) ?: throw Exception("o arquivo baixado veio incompleto. Tente de novo.")
        if (info.packageName != app.packageName) throw Exception("o arquivo baixado não é o PagNow")
        @Suppress("DEPRECATION") val novo = if (Build.VERSION.SDK_INT >= 28) info.longVersionCode.toInt() else info.versionCode
        if (novo <= codigoAtual) throw Exception("este tablet já está com a versão mais nova")
        Diag.log("atualização: instalando ${info.versionName} (atual $nomeAtual)")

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
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                // o Android quer que alguém toque em "Instalar": abre a tela dele por cima do caixa
                @Suppress("DEPRECATION") val pedir = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                Diag.log("atualização: Android pediu confirmação")
                if (pedir != null) try { ctx.startActivity(pedir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Throwable) { Diag.log("atualização: não abriu a confirmação: ${e.message}") }
                Atualizacao.avisar(true, "Toque em \"Instalar\" na tela do Android.")
            }
            PackageInstaller.STATUS_SUCCESS -> Diag.log("atualização: instalada")
            else -> {
                val m = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: ""
                Diag.log("atualização: Android recusou ($st) $m")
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
