package br.com.beep.caixa

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.os.SystemClock
import android.view.InputDevice
import android.view.MotionEvent
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayInputStream
import java.io.File
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Abre o PagNow de verdade no aparelho e faz o roteiro (roteiros.json) com toques e leitor.
 * As telas e as respostas do servidor vêm de dentro do app de teste; o aparelho fica sem internet,
 * então nenhuma loja, venda ou cobrança real pode ser tocada.
 */
@RunWith(AndroidJUnit4::class)
class AparelhosTest {
    private val inst = InstrumentationRegistry.getInstrumentation()
    private val app: Context = inst.targetContext
    private val saida = File(app.filesDir, "teste").apply { deleteRecursively(); mkdirs() }
    private val base = "https://app.pagnow.com.br/"
    @Volatile private var motorCaiu = false
    private lateinit var web: WebView

    @Test fun roteiro() {
        val tipo = InstrumentationRegistry.getArguments().getString("tipo") ?: "celular"
        val resultado = JSONObject().put("tipo", tipo).put("android", android.os.Build.VERSION.RELEASE)
            .put("webview", WebView.getCurrentWebViewPackage()?.versionName ?: "?")
        val apps = JSONArray(); var ok = true
        try {
            assertTrue("o aparelho está com internet: o teste não roda para não tocar no sistema real", semInternet())
            val nativas = abrirApp()
            resultado.put("telas_do_app", nativas)
            val lista = JSONObject(ler("roteiros.json")).getJSONArray(tipo)
            for (i in 0 until lista.length()) {
                val r = rodar(lista.getJSONObject(i)); apps.put(r)
                if (r.getJSONArray("problemas").length() > 0) ok = false
            }
        } catch (e: Throwable) { ok = false; resultado.put("erro", e.message ?: e.toString()); try { foto("erro") } catch (_: Throwable) {} }
        try { resultado.put("janela", js("innerWidth+'x'+innerHeight+' (tela '+screen.width+'x'+screen.height+')'")) } catch (_: Throwable) {}
        resultado.put("apps", apps).put("ok", ok)
        File(saida, "resultado.json").writeText(resultado.toString(1))
        assertTrue("problemas encontrados: $resultado", ok)
    }

    private fun semInternet(): Boolean {
        for (alvo in listOf("1.1.1.1" to 443, "app.pagnow.com.br" to 443, "gdnvjpmpfgautrmtkjmx.supabase.co" to 443)) {
            try { Socket().use { it.connect(InetSocketAddress(alvo.first, alvo.second), 3000) }; return false } catch (_: Exception) {}
        }
        return true
    }

    private fun naFrente(): Activity? {
        var a: Activity? = null
        inst.runOnMainSync { a = ActivityLifecycleMonitorRegistry.getInstance().getActivitiesInStage(Stage.RESUMED).firstOrNull() }
        return a
    }

    /** Abre o app como no tablet novo: fotografa e fecha as telas de instalação até sobrar o caixa. */
    private fun abrirApp(): JSONArray {
        val vistas = JSONArray()
        app.startActivity(Intent(app, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        val limite = SystemClock.elapsedRealtime() + 90_000
        var caixaDesde = 0L
        while (SystemClock.elapsedRealtime() < limite) {
            SystemClock.sleep(700)
            val a = naFrente()
            if (a is MainActivity) {
                if (caixaDesde == 0L) caixaDesde = SystemClock.elapsedRealtime()
                if (SystemClock.elapsedRealtime() - caixaDesde > 5000) { assumir(a); return vistas }
            } else if (a != null) {
                caixaDesde = 0L
                val n = a.javaClass.simpleName
                SystemClock.sleep(1500); foto("app-$n"); vistas.put(n)
                inst.runOnMainSync { a.finish() }
            } else caixaDesde = 0L
        }
        throw IllegalStateException("o app não ficou aberto na tela do caixa")
    }

    private fun assumir(a: MainActivity) {
        web = MainActivity::class.java.getDeclaredField("web").apply { isAccessible = true }.get(a) as WebView
        inst.runOnMainSync {
            web.webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(v: WebView, req: WebResourceRequest) = responder(req)
                override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { motorCaiu = true; return true }
            }
            web.setNetworkAvailable(true)
        }
    }

    private fun ler(p: String) = inst.context.assets.open(p).bufferedReader().use { it.readText() }

    private fun responder(req: WebResourceRequest): WebResourceResponse? {
        val u = req.url
        if (u.scheme != "https" && u.scheme != "http") return null
        var p = (u.path ?: "/").trimStart('/')
        if (p.isEmpty() || p.endsWith("/")) p += "index.html"
        val tipo = when (p.substringAfterLast('.')) {
            "html" -> "text/html"; "js", "mjs" -> "text/javascript"; "css" -> "text/css"; "svg" -> "image/svg+xml"; "png" -> "image/png"
            "webp" -> "image/webp"; "woff2" -> "font/woff2"; "wasm" -> "application/wasm"; "json", "webmanifest" -> "application/json"; else -> "application/octet-stream"
        }
        val texto = tipo.startsWith("text/") || tipo == "application/json" || tipo == "image/svg+xml"
        val corpo = if (u.host == "app.pagnow.com.br") try { inst.context.assets.open("site/$p") } catch (_: Exception) { null } else null
        return if (corpo != null) WebResourceResponse(tipo, if (texto) "utf-8" else null, 200, "OK", mapOf("Cache-Control" to "no-store"), corpo)
        else WebResourceResponse("text/plain", "utf-8", 404, "Nao encontrado", emptyMap(), ByteArrayInputStream(ByteArray(0)))
    }

    private val rastros = JSONArray()

    private fun js(codigo: String): Any? {
        if (motorCaiu) throw IllegalStateException("o motor da página (WebView) caiu")
        val fim = CountDownLatch(1); var r: String? = null
        inst.runOnMainSync { web.evaluateJavascript("(()=>{try{return $codigo}catch(e){return {falhou:String(e)}}})()") { r = it; fim.countDown() } }
        if (!fim.await(20, TimeUnit.SECONDS)) throw IllegalStateException("a tela travou por 20 s")
        return r?.let { JSONTokener(it).nextValue() }
    }

    private fun rodar(r: JSONObject): JSONObject {
        val problemas = JSONArray(); val avisos = JSONArray(); val feitos = JSONArray(); val nome = r.getString("app"); val inicio = SystemClock.elapsedRealtime()
        try {
            inst.runOnMainSync { web.loadUrl(base + r.getString("pagina")) }
            val passos = r.getJSONArray("passos")
            for (i in 0 until passos.length()) {
                val s = passos.getJSONObject(i)
                when {
                    s.has("esperar") -> { esperar(s.getString("esperar"), s.getString("diz")); feitos.put(s.getString("diz")) }
                    s.has("bipar") -> comNovaTentativa(avisos, "leitor", { bipar(s.getString("bipar")) }) { leituraChegou(s.getString("bipar")) }
                    s.has("tocar") -> comNovaTentativa(avisos, "toque em ${s.getString("tocar")}", { tocar(s.getString("tocar")) }) { toqueChegou() }
                    s.has("preencher") -> js("__teste.preencher(${s.getJSONObject("preencher")})")
                    s.has("js") -> js(s.getString("js"))
                    s.has("foto") -> {
                        SystemClock.sleep(1200); foto("$nome-${s.getString("foto")}")
                        val m = js("__teste.medir()") as? JSONArray ?: throw IllegalStateException("não consegui medir a tela")
                        for (k in 0 until m.length()) problemas.put("${s.getString("foto")}: ${m.getString(k)}")
                    }
                }
            }
        } catch (e: Throwable) { problemas.put("PAROU: ${e.message}"); try { foto("$nome-parou") } catch (_: Throwable) {} }
        try {
            val e = js("__teste.erros()") as JSONObject
            for ((chave, texto) in listOf("erros" to "erro na tela: ", "fora" to "tentou sair para ")) {
                val l = e.getJSONArray(chave); for (k in 0 until l.length()) problemas.put(texto + l.getString(k))
            }
        } catch (e: Throwable) { problemas.put("a página não respondeu no fim: ${e.message}") }
        return JSONObject().put("app", nome).put("nome", r.getString("nome")).put("feitos", feitos).put("problemas", problemas).put("avisos", avisos).put("leituras", rastros)
            .put("segundos", (SystemClock.elapsedRealtime() - inicio) / 1000)
    }

    private fun esperar(cond: String, diz: String) {
        val fim = SystemClock.elapsedRealtime() + 45_000
        while (SystemClock.elapsedRealtime() < fim) { if (js(cond) == true) return; SystemClock.sleep(300) }
        val onde = js("location.href+' · tela '+(document.querySelector('.tela.on')||{}).id+' · servidor de teste '+typeof __teste+' · '+document.readyState+' · '+((document.querySelector('#contItens')||{}).textContent||'')+' · foco '+(document.activeElement||{}).id+' · '+JSON.stringify(__teste.teclas())+' · '+__teste.rastro()")
        throw IllegalStateException("não aconteceu: $diz ($onde)")
    }

    /**
     * O emulador do GitHub às vezes para por meio segundo no meio de uma tecla ou de um toque, e o Android repete a tecla
     * ou troca o toque por um "segurar". Só quando a página prova que recebeu a entrada errada o passo é repetido, como a
     * pessoa faria, e isso sai no relatório como aviso. Entrada certa com resultado errado continua sendo defeito.
     */
    private fun comNovaTentativa(avisos: JSONArray, oque: String, acao: () -> Unit, conferir: () -> String?) {
        for (vez in 1..3) {
            js("__teste.marcar()"); acao()
            val erro = conferir() ?: return
            val porCima = naFrente() !is MainActivity
            avisos.put("$oque, tentativa $vez: $erro" + if (porCima) ". Outra tela do Android estava por cima do app" else "")
            // na loja o modo quiosque segura o app na frente; aqui ele volta como a pessoa voltaria
            if (porCima) app.startActivity(Intent(app, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
            SystemClock.sleep(2000)
        }
        throw IllegalStateException("$oque: o aparelho virtual não entregou a entrada certa em 3 tentativas (${janelas()})")
    }

    /** O que está por cima do app, para explicar um toque que não chegou. */
    private fun janelas(): String = try {
        android.os.ParcelFileDescriptor.AutoCloseInputStream(inst.uiAutomation.executeShellCommand("dumpsys window")).bufferedReader().readLines()
            .filter { "mCurrentFocus" in it || Regex("Window #\\d+").containsMatchIn(it) }.map { it.trim().replace(Regex("Window(\\{| #\\d+ Window\\{)\\w+ u\\d+ "), "") }.distinct().take(20).joinToString("; ")
    } catch (e: Exception) { "sem a lista de janelas: ${e.message}" }

    private fun leituraChegou(codigo: String): String? {
        var t = JSONObject(); val fim = SystemClock.elapsedRealtime() + 8000
        do { SystemClock.sleep(300); t = js("__teste.teclas()") as JSONObject } while (!t.getBoolean("enter") && SystemClock.elapsedRealtime() < fim)
        val lidas = t.getString("lidas")
        if (rastros.length() < 6) rastros.put("$codigo: ${js("__teste.rastro()")}")
        // o leitor de verdade não para no meio do código; o caixa fecha a leitura depois de 150 ms sem tecla
        return if (lidas == codigo && t.getBoolean("enter") && (t.getInt("pausa") < 140 || "não encontrado" !in t.getString("aviso"))) null
        else "chegou $lidas no lugar de $codigo (teclas repetidas pelo Android: ${t.getInt("repetidas")}, maior pausa ${t.getInt("pausa")} ms)"
    }

    private fun toqueChegou(): String? {
        var t = JSONObject(); val fim = SystemClock.elapsedRealtime() + 5000
        do { SystemClock.sleep(300); t = js("__teste.toques()") as JSONObject } while (!t.getBoolean("clicou") && SystemClock.elapsedRealtime() < fim)
        return if (t.getBoolean("clicou")) null else "o toque não virou clique (a página viu: ${t.getString("vistos")})"
    }

    /** Leitor de código de barras: para o Android ele é um teclado que digita o código e aperta Enter. */
    private fun bipar(codigo: String) {
        SystemClock.sleep(1500) // ritmo de uma pessoa: pega o próximo produto e passa no leitor
        // sem esperar o app a cada número: o leitor de verdade manda o código inteiro de uma vez, em milésimos de segundo
        for (tecla in codigo.map { android.view.KeyEvent.KEYCODE_0 + (it - '0') } + android.view.KeyEvent.KEYCODE_ENTER) {
            for (acao in listOf(android.view.KeyEvent.ACTION_DOWN, android.view.KeyEvent.ACTION_UP)) {
                val t = SystemClock.uptimeMillis()
                inst.uiAutomation.injectInputEvent(android.view.KeyEvent(t, t, acao, tecla, 0, 0, android.view.KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD), false)
            }
            SystemClock.sleep(8)
        }
    }

    /** Toque de dedo no centro do botão, no lugar onde ele aparece na tela. */
    private fun tocar(sel: String) {
        SystemClock.sleep(600)
        val a = js("__teste.alvo(${JSONObject.quote(sel)})") as JSONObject
        if (a.has("erro")) throw IllegalStateException(a.getString("erro"))
        SystemClock.sleep(250) // a página pode ter rolado até o botão
        val pos = IntArray(2); inst.runOnMainSync { web.getLocationOnScreen(pos) }
        val escala = web.width / a.getDouble("largura")
        val x = (pos[0] + a.getDouble("x") * escala).toFloat(); val y = (pos[1] + a.getDouble("y") * escala).toFloat()
        val t = SystemClock.uptimeMillis()
        for ((acao, quando) in listOf(MotionEvent.ACTION_DOWN to t, MotionEvent.ACTION_UP to t + 70)) {
            val ev = MotionEvent.obtain(t, quando, acao, x, y, 0).apply { source = InputDevice.SOURCE_TOUCHSCREEN }
            val foi = inst.uiAutomation.injectInputEvent(ev, true); ev.recycle()
            if (!foi) throw IllegalStateException("o Android recusou o toque em $sel")
            SystemClock.sleep(70)
        }
    }

    private fun foto(nome: String) {
        val b = inst.uiAutomation.takeScreenshot() ?: return
        File(saida, "$nome.jpg").outputStream().use { b.compress(Bitmap.CompressFormat.JPEG, 82, it) }
        b.recycle()
    }
}
