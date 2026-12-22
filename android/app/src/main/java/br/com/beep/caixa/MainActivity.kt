package br.com.beep.caixa

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * O caixa Beep (o mesmo site do navegador) rodando dentro do app, com uma ponte "BeepNativo"
 * para a maquininha e para a voz. O site continua sendo atualizado sem reinstalar o app.
 */
class MainActivity : AppCompatActivity() {
    companion object {
        /** O caixa foi reiniciado pelo reinício de madrugada: abre a página do zero. */
        @Volatile private var doZero = false
        // app.pagnow.com.br: domínio próprio (o endereço antigo do GitHub passa a redirecionar para ele)
        private val HOSTS_OK = setOf("tomamorim-gif.github.io", "app.pagnow.com.br")
        private const val REQ_PERM = 10
    }

    private lateinit var web: WebView
    private var tts: TextToSpeech? = null
    private var ttsPronto = false
    private var pedidoWeb: PermissionRequest? = null
    /** Reconhecimento de voz do próprio Android: o do WebView falha ou corta a fala dentro do app. */
    private var reconhecedor: SpeechRecognizer? = null
    private var ultimoNivel = 0L
    private var escutando = false
    private var escutaPronta = false
    private var tentativaEscuta = 0
    private val mao = Handler(Looper.getMainLooper())
    /** Página que está aberta (autoatendimento ou vendedor), para recarregar se o quiosque trocar. */
    private var paginaAberta = ""
    // 5 toques seguidos no canto superior esquerdo abrem a área do responsável (PIN do quiosque)
    private var toquesCanto = 0
    private var primeiroToque = 0L

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        // alarme antifurto: o caixa aparece e acende a tela mesmo com o tablet bloqueado
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
        else window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
        window.statusBarColor = Color.BLACK
        window.navigationBarColor = Color.BLACK

        web = WebView(this)
        web.setBackgroundColor(Color.parseColor("#0B0B0B"))
        setContentView(web)
        telaCheia()

        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_DEFAULT
            allowFileAccess = false
            allowContentAccess = false
            setSupportZoom(false)
            builtInZoomControls = false
            userAgentString = "$userAgentString BeepCaixaApp/${BuildConfig.VERSION_NAME}"
        }
        WebView.setWebContentsDebuggingEnabled(false)
        web.addJavascriptInterface(Ponte(), "BeepNativo")

        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                val u = req.url
                if (u.scheme == "https" && u.host in HOSTS_OK) return false
                // links externos (anúncios, WhatsApp) não saem do caixa: o caixa é de uso público
                return true
            }
            // o motor da página (WebView) caiu ou foi atualizado: sem isto o Android fecha o app inteiro.
            // Abre o caixa de novo na hora, com uma página nova.
            @androidx.annotation.RequiresApi(26)
            override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                Diag.log("motor da página caiu (${if (detail.didCrash()) "erro" else "memória"}): reabrindo o caixa")
                try { (view.parent as? android.view.ViewGroup)?.removeView(view); view.destroy() } catch (_: Throwable) {}
                webMorta = true
                startActivity(Intent(this@MainActivity, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
                finish()
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                val origem = request.origin
                if (origem.host !in HOSTS_OK) { request.deny(); return }
                val faltando = mutableListOf<String>()
                if (request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE) && !tem(Manifest.permission.CAMERA)) faltando += Manifest.permission.CAMERA
                if (request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) && !tem(Manifest.permission.RECORD_AUDIO)) faltando += Manifest.permission.RECORD_AUDIO
                if (faltando.isEmpty()) request.grant(request.resources)
                else { pedidoWeb = request; ActivityCompat.requestPermissions(this@MainActivity, faltando.toTypedArray(), REQ_PERM) }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { /* botão voltar desativado no caixa */ }
        })

        tts = TextToSpeech(this) { st ->
            if (st == TextToSpeech.SUCCESS) {
                tts?.language = Locale("pt", "BR")
                escolherVoz()
                // avisa o site quando a fala termina de verdade: só então o caixa abre o microfone
                // (antes o fim era estimado e o caixa ouvia a própria voz)
                tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(id: String?) {}
                    override fun onDone(id: String?) { fimFala(id) }
                    @Deprecated("API antiga") override fun onError(id: String?) { fimFala(id) }
                    override fun onError(id: String?, codigo: Int) { fimFala(id) }
                    override fun onStop(id: String?, interrompida: Boolean) { fimFala(id) }
                })
                ttsPronto = true
            }
        }

        Trava.aoMudar = { fase, motivo -> js("window.beepTrava&&window.beepTrava(${q(fase)},${q(motivo)})") }
        pedirPermissoesIniciais()
        prepararEscuta()
        paginaAberta = Quiosque.pagina
        // reinício de madrugada: a página começa do zero (sem o histórico guardado)
        if (savedInstanceState == null || doZero) web.loadUrl(Quiosque.url) else web.restoreState(savedInstanceState)
        doZero = false

        // primeira vez: abre a configuração da maquininha
        if (Pagamento.maquininhaEndereco == null && savedInstanceState == null) {
            startActivity(Intent(this, MaquininhaActivity::class.java))
        }
    }

    private fun tem(p: String) = ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED

    private fun pedirPermissoesIniciais() {
        val lista = mutableListOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) { lista += Manifest.permission.BLUETOOTH_CONNECT; lista += Manifest.permission.BLUETOOTH_SCAN }
        val falta = lista.filter { !tem(it) }
        if (falta.isNotEmpty()) ActivityCompat.requestPermissions(this, falta.toTypedArray(), REQ_PERM + 1)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_PERM) {
            val r = pedidoWeb ?: return
            pedidoWeb = null
            val ok = r.resources.filter {
                (it == PermissionRequest.RESOURCE_VIDEO_CAPTURE && tem(Manifest.permission.CAMERA)) ||
                    (it == PermissionRequest.RESOURCE_AUDIO_CAPTURE && tem(Manifest.permission.RECORD_AUDIO))
            }
            if (ok.isEmpty()) r.deny() else r.grant(ok.toTypedArray())
        }
    }

    private fun telaCheia() {
        WindowCompat.setDecorFitsSystemWindows(window, true)
        val c = WindowInsetsControllerCompat(window, window.decorView)
        c.hide(WindowInsetsCompat.Type.systemBars())
        c.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) telaCheia()
    }

    // vigia: renova a cada 20 s o alarme que traz o caixa de volta se o app for fechado sem aviso
    private var webMorta = false
    private val vigia = object : Runnable { override fun run() { Quiosque.vigiar(); mao.postDelayed(this, Quiosque.RENOVA_MS) } }

    override fun onResume() {
        super.onResume(); web.onResume()
        abrirPaginaCerta()
        Quiosque.naTela = true
        Quiosque.voltouATela()
        mao.removeCallbacks(vigia); mao.post(vigia)
        Quiosque.religarSeHora()
        Quiosque.garantir(this)
        Reinicio.caixa = { motivo -> runOnUiThread { reiniciarSeParado(motivo) } }
        Atualizacao.parado = perguntaParado
        js("window.beepNativoVoltou&&window.beepNativoVoltou()")
        prepararSeNovo()
    }

    /**
     * Tablet novo (quiosque nunca configurado, quem está na frente é quem instala): abre "Preparar este tablet"
     * uma vez por versão do app. Com o quiosque configurado nunca abre sozinha (o cliente não vê); fica na área do responsável.
     */
    private fun prepararSeNovo() {
        if (Quiosque.ligado || Quiosque.temPin) return
        val p = getSharedPreferences("pagnow_preparar", MODE_PRIVATE)
        if (p.getString("mostrada", null) == BuildConfig.VERSION_NAME) return
        p.edit().putString("mostrada", BuildConfig.VERSION_NAME).apply()
        startActivity(Intent(this, PrepararActivity::class.java))
    }

    /**
     * Reinício de madrugada (ver Reinicio): só com o caixa parado. Tablet com proteção total e sem PIN do Android
     * reinicia inteiro; nos outros, o caixa reabre do zero dentro do app (motor da página novo), sem sair da tela.
     */
    private fun reiniciarSeParado(motivo: String) {
        if (isFinishing || webMorta) { Reinicio.tentarDeNovo(); return }
        caixaParado { livre ->
            if (!livre || isFinishing || webMorta) {
                Diag.log("reinício: caixa em uso (venda, maquininha ou trava), tento de novo em 5 min"); Reinicio.tentarDeNovo(); return@caixaParado
            }
            if (Reinicio.podeReiniciarTablet()) {
                Reinicio.registrar("tablet")
                Diag.log("reinício $motivo: reiniciando o tablet (volta sozinho no caixa)")
                // alguns segundos para o registro chegar ao servidor antes de desligar
                Handler(Looper.getMainLooper()).postDelayed({ if (!Reinicio.reiniciarTablet()) reabrirDoZero() }, 8000)
            } else {
                Reinicio.registrar("caixa")
                Diag.log("reinício $motivo: reabrindo o caixa do zero (${if (Quiosque.protecaoTotal()) "PIN do Android ligado" else "proteção básica"})")
                reabrirDoZero()
            }
        }
    }

    /**
     * Caixa parado: sem compra na tela, sem maquininha cobrando e trava sem alarme.
     * Usado pelo reinício de madrugada e pela atualização pedida pelo Painel.
     */
    private val perguntaParado: ((Boolean) -> Unit) -> Unit = { volta -> runOnUiThread { caixaParado(volta) } }
    private fun caixaParado(volta: (Boolean) -> Unit) {
        // fora da tela (Administração, ajustes do Android): não está parado
        if (isFinishing || webMorta || !Quiosque.naTela) { volta(false); return }
        val trava = try { Trava.estadoJson().optString("estado", "normal") } catch (_: Throwable) { "normal" }
        if (Pagamento.cobrando || trava == "alarme" || trava == "pre") { volta(false); return }
        // página antiga (aberta antes desta versão, sem beepOcioso): só na tela de espera, sem a pergunta de 18+
        val conferir = "(function(){try{if(typeof window.beepOcioso==='function')return !!window.beepOcioso();" +
            "var t=document.querySelector('.tela.on'),i=document.getElementById('idade');" +
            "return !!t&&['espera','contT','ativar'].indexOf(t.id)>=0&&!(i&&i.classList.contains('on'))}catch(e){return false}})()"
        try { web.evaluateJavascript(conferir) { r -> volta(r == "true" && !isFinishing && !webMorta) } } catch (_: Throwable) { volta(false) }
    }

    /** Fecha e abre o caixa de novo na mesma tarefa: o quiosque continua fixado e a memória do motor da página é liberada. */
    private fun reabrirDoZero() {
        if (isFinishing) return
        try { web.clearCache(false) } catch (_: Throwable) {}
        doZero = true
        recreate()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.getBooleanExtra("recarregar", false)) web.reload()
        Quiosque.garantir(this)
    }

    private fun abrirPaginaCerta() {
        if (Quiosque.pagina != paginaAberta) { paginaAberta = Quiosque.pagina; web.loadUrl(Quiosque.url) }
    }

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        if (ev.actionMasked == MotionEvent.ACTION_DOWN) {
            val canto = 80 * resources.displayMetrics.density
            if (ev.x <= canto && ev.y <= canto) {
                val agora = SystemClock.elapsedRealtime()
                if (agora - primeiroToque > 3000) { primeiroToque = agora; toquesCanto = 0 }
                if (++toquesCanto >= 5) { toquesCanto = 0; primeiroToque = 0; abrirQuiosque() }
            } else toquesCanto = 0
        }
        return super.dispatchTouchEvent(ev)
    }

    private fun abrirQuiosque() = startActivity(Intent(this, QuiosqueActivity::class.java))
    // avisa o servidor que o PagNow saiu da tela ("Sistema fora do ar"); a volta é avisada pelo beepNativoVoltou no onResume
    override fun onPause() {
        Quiosque.naTela = false
        Reinicio.caixa = null
        mao.removeCallbacks(vigia)
        if (!webMorta) { web.evaluateJavascript("window.beepSaiuTela&&window.beepSaiuTela()", null); web.onPause() }
        super.onPause()
    }
    // fora da tela (Início, outro app, app fechado): com o quiosque ligado, o caixa volta sozinho em 1 min
    override fun onStop() { Quiosque.saiuDaTela(); super.onStop() }
    override fun onSaveInstanceState(outState: Bundle) { super.onSaveInstanceState(outState); if (!webMorta && !doZero) web.saveState(outState) }
    override fun onDestroy() { Trava.aoMudar = null; if (Atualizacao.parado === perguntaParado) Atualizacao.parado = null; try { telaThread.quitSafely() } catch (_: Throwable) {}; tts?.shutdown(); reconhecedor?.destroy(); if (!webMorta) web.destroy(); super.onDestroy() }

    // voz mais natural em português do Brasil instalada no tablet: só vozes que funcionam sem internet
    // (a internet da loja é instável), maior qualidade e menor atraso; se nada servir, fica a voz padrão
    private fun escolherVoz() {
        try {
            val t = tts ?: return
            val opcoes = (t.voices ?: emptySet()).filter {
                it.locale.language == "pt" && (it.locale.country == "BR" || it.locale.country.isEmpty()) &&
                    !it.isNetworkConnectionRequired && !(it.features?.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) ?: false)
            }
            val melhor = opcoes.sortedWith(compareByDescending<android.speech.tts.Voice> { it.quality }.thenBy { it.latency }.thenBy { it.name }).firstOrNull()
            if (melhor != null) t.voice = melhor
            t.setSpeechRate(1.05f)
            t.setPitch(1.0f)
        } catch (e: Exception) { }
    }

    private fun fimFala(id: String?) { if (id != null && id != "beep") js("window.beepFalaFim&&window.beepFalaFim(${q(id)})") }

    /** Resultado da escuta volta em window.beepVoz(tipo, dado): pronto, nivel, parcial, final (lista de frases), erro (código), fim. */
    private fun voz(tipo: String, dado: String = "null") = js("window.beepVoz&&window.beepVoz(${q(tipo)},$dado)")

    private val ouvinte = object : RecognitionListener {
        override fun onReadyForSpeech(p: Bundle?) { escutaPronta = true; voz("pronto") }
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rms: Float) {
            val agora = SystemClock.elapsedRealtime()
            if (agora - ultimoNivel > 110) { ultimoNivel = agora; voz("nivel", rms.toString()) }
        }
        override fun onBufferReceived(b: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onError(codigo: Int) {
            // ocupado, cliente ou serviço caiu: o reconhecedor fica ruim; recria na próxima escuta
            if (codigo == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || codigo == SpeechRecognizer.ERROR_CLIENT || codigo == 11) descartarReconhecedor()
            // o 1º start de um reconhecedor recém-criado às vezes falha calado ou com erro: tenta de novo sozinho, uma vez
            if (!escutaPronta && tentativaEscuta == 1 && (codigo == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || codigo == SpeechRecognizer.ERROR_CLIENT || codigo == 11)) { mao.postDelayed({ iniciarEscuta(2) }, 250); return }
            escutando = false; voz("erro", codigo.toString())
        }
        override fun onResults(r: Bundle?) {
            escutando = false
            val l = r?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) ?: arrayListOf()
            voz("final", JSONArray(l).toString())
        }
        override fun onPartialResults(r: Bundle?) {
            val t = r?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: return
            if (t.isNotBlank()) voz("parcial", q(t))
        }
        override fun onEvent(t: Int, p: Bundle?) {}
    }

    private fun novoReconhecedor(): SpeechRecognizer =
        reconhecedor ?: SpeechRecognizer.createSpeechRecognizer(this).also { reconhecedor = it; it.setRecognitionListener(ouvinte) }

    private fun descartarReconhecedor() { try { reconhecedor?.destroy() } catch (e: Exception) {}; reconhecedor = null }

    /** Cria o reconhecedor antes da primeira escuta (o 1º uso era o que travava). */
    private fun prepararEscuta() {
        if (reconhecedor == null && tem(Manifest.permission.RECORD_AUDIO) && SpeechRecognizer.isRecognitionAvailable(this)) novoReconhecedor()
    }

    private fun iniciarEscuta(tentativa: Int = 1) {
        if (!tem(Manifest.permission.RECORD_AUDIO)) { voz("erro", SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS.toString()); return }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { voz("erro", "-1"); return }
        tts?.stop()
        mao.removeCallbacksAndMessages(null)
        if (escutando) reconhecedor?.cancel()
        if (tentativa > 1) descartarReconhecedor()
        tentativaEscuta = tentativa; escutaPronta = false; escutando = true
        val r = novoReconhecedor()
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "pt-BR")
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
            // espera a pessoa terminar a lista ("duas coca... e um fini") sem cortar no meio
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1600L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1600L)
            putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, packageName)
        }
        try { r.startListening(i) } catch (e: Exception) { escutando = false; descartarReconhecedor(); voz("erro", "-1"); return }
        // se em 3 s o microfone não abriu, recria o reconhecedor e tenta de novo (uma vez)
        if (tentativa == 1) mao.postDelayed({ if (escutando && !escutaPronta) iniciarEscuta(2) }, 3000)
    }

    private fun js(code: String) = runOnUiThread { web.evaluateJavascript(code, null) }

    // ---------- tela do caixa no vídeo de segurança ----------
    // O site pede um quadro da própria tela (window.beepTelaQuadro recebe um JPEG pequeno) e grava junto com a
    // câmera frontal. É a janela do próprio app (PixelCopy): o Android não pede autorização, ao contrário de gravar
    // a tela inteira do aparelho (MediaProjection), que exige um "Permitir" a cada gravação.
    private val telaThread by lazy { android.os.HandlerThread("tela-caixa").apply { start() } }
    private val telaMao by lazy { Handler(telaThread.looper) }
    @Volatile private var telaOcupada = false
    private var telaBmp: android.graphics.Bitmap? = null
    private fun capturarTela(largura: Int) {
        try {
            val w = web.width; val h = web.height
            if (Build.VERSION.SDK_INT < 26 || w <= 0 || h <= 0 || isFinishing || webMorta) { telaOcupada = false; return }
            val bw = largura.coerceIn(160, 960); val bh = (h.toLong() * bw / w).toInt().coerceAtLeast(1)
            val bmp = telaBmp?.takeIf { it.width == bw && it.height == bh }
                ?: android.graphics.Bitmap.createBitmap(bw, bh, android.graphics.Bitmap.Config.ARGB_8888).also { telaBmp = it }
            val loc = IntArray(2); web.getLocationInWindow(loc)
            val origem = android.graphics.Rect(loc[0], loc[1], loc[0] + w, loc[1] + h)
            android.view.PixelCopy.request(window, origem, bmp, { r ->
                if (r != android.view.PixelCopy.SUCCESS) { telaOcupada = false; return@request }
                try {
                    val out = java.io.ByteArrayOutputStream()
                    bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 62, out)
                    val b64 = android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP)
                    js("window.beepTelaQuadro&&window.beepTelaQuadro('data:image/jpeg;base64,$b64')")
                } catch (_: Throwable) {}
                telaOcupada = false
            }, telaMao)
        } catch (_: Throwable) { telaOcupada = false }
    }
    private fun q(s: String) = JSONObject.quote(s)

    inner class Ponte {
        @JavascriptInterface fun disponivel(): Boolean = true
        @JavascriptInterface fun versao(): String = BuildConfig.VERSION_NAME
        /** Pede um quadro da tela do caixa (largura em px); chega em window.beepTelaQuadro(dataUrl). Ignora se o anterior ainda não saiu. */
        @JavascriptInterface fun telaPedir(largura: Int) {
            if (telaOcupada || Build.VERSION.SDK_INT < 26) return
            telaOcupada = true
            runOnUiThread { capturarTela(largura) }
        }
        /** true = o Android não restringe a bateria do PagNow (não fecha o app de madrugada). */
        @JavascriptInterface fun bateriaLivre(): Boolean =
            (getSystemService(POWER_SERVICE) as android.os.PowerManager).isIgnoringBatteryOptimizations(packageName)

        /** Carga do tablet para a tela inicial e o Painel: {"pct":79,"carregando":true}. */
        @JavascriptInterface fun bateria(): String = try {
            val i = registerReceiver(null, android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            val nivel = i?.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1) ?: -1
            val escala = i?.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, 100) ?: 100
            val ligado = (i?.getIntExtra(android.os.BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0
            val pct = if (nivel >= 0 && escala > 0) Math.round(nivel * 100f / escala) else -1
            JSONObject().put("pct", pct).put("carregando", ligado).toString()
        } catch (_: Throwable) { "{}" }

        /** Brilho só da tela do caixa (0.01 a 1). Valor negativo devolve o brilho do Android. Usado para escurecer o caixa parado. */
        @JavascriptInterface fun brilho(nivel: Float) {
            runOnUiThread {
                try {
                    val a = window.attributes
                    a.screenBrightness = if (nivel < 0f) android.view.WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE else nivel.coerceIn(0.01f, 1f)
                    window.attributes = a
                } catch (_: Throwable) {}
            }
        }

        @JavascriptInterface fun status(): String {
            val o = JSONObject()
            o.put("app", BuildConfig.VERSION_NAME)
            o.put("maquininha", Pagamento.maquininhaNome ?: JSONObject.NULL)
            o.put("cobrando", Pagamento.cobrando)
            o.put("bluetooth", Pagamento.bluetoothLigado())
            o.put("cartao", Pagamento.maquininhaEndereco != null)
            return o.toString()
        }

        @JavascriptInterface fun configurar() {
            runOnUiThread { startActivity(Intent(this@MainActivity, MaquininhaActivity::class.java)) }
        }

        /** Cobra na maquininha. O resultado volta em window.beepPagResultado(id, json); mensagens em window.beepPagEvento(id, texto). */
        @JavascriptInterface fun cobrar(id: String, valorCentavos: Int, forma: String) {
            Pagamento.cobrar(valorCentavos, forma, id.filter { it.isLetterOrDigit() },
                evento = { m -> js("window.beepPagEvento&&window.beepPagEvento(${q(id)},${q(m)})") },
                fim = { r -> js("window.beepPagResultado&&window.beepPagResultado(${q(id)},${r})") })
        }

        @JavascriptInterface fun cancelarCobranca() = Pagamento.cancelar()

        /** Configuração do quiosque que veio do Painel (junto com o catálogo). */
        @JavascriptInterface fun quiosque(json: String?) {
            runOnUiThread {
                if (Quiosque.aplicarDoPainel(json, this@MainActivity)) {
                    abrirPaginaCerta()
                    // quiosque ligado pelo Painel com ajuste do Android faltando: pede o PIN e segue para "Preparar este tablet"
                    // (fecha sozinha em 60 s se ninguém estiver no tablet)
                    if (Quiosque.ligado && Quiosque.ajustesFaltando().isNotEmpty())
                        startActivity(Intent(this@MainActivity, QuiosqueActivity::class.java).putExtra(QuiosqueActivity.PREPARAR, true))
                }
            }
        }
        @JavascriptInterface fun quiosqueEstado(): String = Quiosque.estado().toString()
        /** Trava antifurto: {"estado":"normal|pre|alarme","motivo":…,"ligada":…,"armada":…}. */
        @JavascriptInterface fun travaEstado(): String = Trava.estadoJson().toString()
        /** Trava antifurto ligada ou desligada pelo Painel (vem junto com o catálogo). */
        @JavascriptInterface fun travaLigada(sim: Boolean) { runOnUiThread { Trava.definirLigada(sim) } }
        /** Desarma o alarme com o PIN do quiosque (30 min de manutenção). */
        @JavascriptInterface fun travaDesarmar(pin: String): Boolean = Trava.desarmar(pin.filter { it.isDigit() }.take(6))
        /** Abre a área do responsável (o menu do caixa pode chamar). */
        @JavascriptInterface fun abrirQuiosque() { runOnUiThread { this@MainActivity.abrirQuiosque() } }
        /** Versão da tela (service worker) que a página está usando; aparece na tela de versão. */
        @JavascriptInterface fun informarTela(v: String) { Atualizacao.guardarTela(this@MainActivity, v) }
        /** Tela "Versão do app" com o botão Atualizar (aberta pela Administração, já com o PIN do gerente). */
        /** Painel › Caixas › Atualizar app: versão pedida (número, ex. 41). Devolve a situação para o caixa contar ao Painel. */
        @JavascriptInterface fun atualizarPara(alvo: Int): String { runOnUiThread { Atualizacao.pedidaPeloPainel(this@MainActivity, alvo) }; return Atualizacao.estadoAuto(this@MainActivity) }
        @JavascriptInterface fun atualizacaoEstado(): String = Atualizacao.estadoAuto(this@MainActivity)
        @JavascriptInterface fun abrirAtualizacao() { runOnUiThread { startActivity(Intent(this@MainActivity, AtualizacaoActivity::class.java)) } }

        /** Voz do caixa (o WebView do Android não fala sozinho). */
        @JavascriptInterface fun falar(texto: String) {
            if (ttsPronto) tts?.speak(texto.take(400), TextToSpeech.QUEUE_FLUSH, null, "beep")
        }
        @JavascriptInterface fun calar() { tts?.stop() }
        /** Fala e avisa o fim em window.beepFalaFim(id). */
        @JavascriptInterface fun falarId(texto: String, id: String) {
            if (ttsPronto) tts?.speak(texto.take(400), TextToSpeech.QUEUE_FLUSH, null, id) else fimFala(id)
        }
        @JavascriptInterface fun ouvirDisponivel(): Boolean {
            runOnUiThread { prepararEscuta() }
            return SpeechRecognizer.isRecognitionAvailable(this@MainActivity)
        }
        @JavascriptInterface fun ouvir() { runOnUiThread { iniciarEscuta() } }
        @JavascriptInterface fun pararOuvir() { runOnUiThread { mao.removeCallbacksAndMessages(null); if (escutando) reconhecedor?.cancel(); escutando = false } }
    }
}
