package br.com.beep.caixa

import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

/**
 * Versão do app e da tela do caixa, e o botão "Atualizar agora".
 * Aberta pela Administração do caixa (PIN do gerente) ou pela Área do responsável (PIN do quiosque).
 */
class AtualizacaoActivity : AppCompatActivity() {
    private val amarelo = Color.parseColor("#FFD60A")
    private val fundo = Color.parseColor("#0B0B0B")
    private val cartao = Color.parseColor("#151515")
    private val linha = Color.parseColor("#2A2A2A")
    private val cinza = Color.parseColor("#A1A1AA")
    private val verde = Color.parseColor("#4ADE80")
    private val vermelho = Color.parseColor("#F87171")

    private val ui = Handler(Looper.getMainLooper())
    private val fecharSozinho = Runnable { if (Atualizacao.ocupado) armarFechamento() else voltar() }
    private lateinit var palco: FrameLayout
    private lateinit var valorNova: TextView
    private lateinit var pilulaSit: TextView
    private lateinit var botao: TextView
    private lateinit var barra: View
    private lateinit var trilho: FrameLayout
    private lateinit var recado: TextView
    private var publicada: Atualizacao.Publicada? = null

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.statusBarColor = fundo; window.navigationBarColor = fundo
        palco = FrameLayout(this).apply { setBackgroundColor(fundo) }
        setContentView(palco)
        telaCheia()
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { if (!Atualizacao.ocupado) voltar() }
        })
        Trava.manutencao() // mexendo no tablet com PIN: a trava antifurto não dispara durante a atualização
        montar()
        conferir()
    }

    override fun onResume() {
        super.onResume(); armarFechamento()
        Atualizacao.aoResultado = { ok, msg -> mostrarRecado(msg, if (ok) amarelo else vermelho); if (!ok) liberarBotao() }
        // voltou da tela de permissão do Android: confere de novo
        if (::botao.isInitialized && !Atualizacao.ocupado) ajustarBotao()
    }
    override fun onPause() { ui.removeCallbacks(fecharSozinho); super.onPause() }
    override fun onDestroy() { Atualizacao.aoResultado = null; super.onDestroy() }
    override fun onUserInteraction() { super.onUserInteraction(); armarFechamento() }
    private fun armarFechamento() { ui.removeCallbacks(fecharSozinho); ui.postDelayed(fecharSozinho, 90_000) }

    private fun telaCheia() {
        WindowCompat.setDecorFitsSystemWindows(window, true)
        val c = WindowInsetsControllerCompat(window, window.decorView)
        c.hide(WindowInsetsCompat.Type.systemBars())
        c.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }
    override fun onWindowFocusChanged(hasFocus: Boolean) { super.onWindowFocusChanged(hasFocus); if (hasFocus) telaCheia() }

    private fun voltar() {
        startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
        finish()
    }

    // ---------------------------------------------------------------- tela
    private fun montar() {
        val scroll = ScrollView(this).apply { isFillViewport = true; isVerticalScrollBarEnabled = false }
        val externo = LinearLayout(this).apply { gravity = Gravity.CENTER; orientation = LinearLayout.VERTICAL; setPadding(dp(24), dp(32), dp(24), dp(32)) }
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        externo.addView(col, LinearLayout.LayoutParams(minOf(dp(520), resources.displayMetrics.widthPixels - dp(48)), -2))
        scroll.addView(externo)
        palco.addView(scroll, FrameLayout.LayoutParams(-1, -1))

        val cab = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        cab.addView(texto("Versão do app", 28, Color.WHITE, true), LinearLayout.LayoutParams(0, -2, 1f))
        pilulaSit = pilula("Conferindo…", cinza)
        cab.addView(pilulaSit)
        col.addView(cab)
        col.addView(texto("Atualize por aqui, sem baixar nada pelo navegador.", 15, cinza).apply { setPadding(0, dp(6), 0, 0) })

        // quadro com as versões: rótulo à esquerda, valor à direita, mesma altura em todas as linhas
        val b = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(4), dp(16), dp(4)); background = caixa(cartao, linha, 18) }
        col.addView(b, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(20) })
        val divisor = { b.addView(View(this).apply { setBackgroundColor(linha) }, LinearLayout.LayoutParams(-1, dp(1))) }
        b.addView(linhaValor("App neste tablet", Atualizacao.nomeAtual))
        divisor()
        val ln = linhaValor("Versão mais nova", "…"); valorNova = ln.getChildAt(1) as TextView
        b.addView(ln)
        divisor()
        b.addView(linhaValor("Tela do caixa", Atualizacao.telaVersao(this) ?: "—"))

        // barra de progresso do download
        trilho = FrameLayout(this).apply { background = caixa(Color.parseColor("#1F1F1F"), linha, 99); visibility = View.GONE }
        barra = View(this).apply { background = caixa(amarelo, amarelo, 99) }
        trilho.addView(barra, FrameLayout.LayoutParams(0, -1))
        col.addView(trilho, LinearLayout.LayoutParams(-1, dp(10)).apply { topMargin = dp(22) })

        botao = TextView(this).apply {
            gravity = Gravity.CENTER; setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            isClickable = true
            setOnClickListener { acaoBotao() }
        }
        col.addView(botao, LinearLayout.LayoutParams(-1, dp(56)).apply { topMargin = dp(18) })

        recado = texto("", 14, cinza).apply { gravity = Gravity.CENTER; visibility = View.GONE; setPadding(0, dp(12), 0, 0) }
        col.addView(recado, LinearLayout.LayoutParams(-1, -2))

        col.addView(texto(comoFunciona(), 14, cinza).apply { setPadding(0, dp(18), 0, 0) })

        col.addView(TextView(this).apply {
            text = "Voltar ao caixa"; gravity = Gravity.CENTER; setTextColor(Color.WHITE); setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            background = caixa(Color.parseColor("#1F1F1F"), linha, 14); isClickable = true
            setOnClickListener { if (!Atualizacao.ocupado) voltar() }
        }, LinearLayout.LayoutParams(-1, dp(54)).apply { topMargin = dp(24) })
        ajustarBotao()
    }

    private fun comoFunciona() = if (Quiosque.protecaoTotal())
        "Este tablet tem proteção total: a atualização instala sozinha. O caixa fecha e abre de novo em cerca de 1 minuto."
    else
        "O Android mostra a tela \"Instalar\": toque uma vez. Depois o caixa abre de novo sozinho. Na primeira vez, ele também pede para permitir instalar pelo PagNow."

    private fun conferir() {
        valorNova.text = "…"; pilula(pilulaSit, "Conferindo…", cinza)
        Atualizacao.conferir { p, erro ->
            if (isFinishing) return@conferir
            publicada = p
            if (p == null || p.codigo <= 0) {
                valorNova.text = "—"; pilula(pilulaSit, "Sem resposta", amarelo)
                mostrarRecado(if (erro != null) "Não deu para conferir a versão mais nova. Veja a internet do tablet e toque em Conferir de novo." else "", amarelo)
            } else {
                valorNova.text = p.nome
                if (p.codigo > Atualizacao.codigoAtual) pilula(pilulaSit, "Tem atualização", amarelo) else pilula(pilulaSit, "Em dia", verde)
            }
            ajustarBotao()
        }
    }

    private fun temNova() = (publicada?.codigo ?: 0) > Atualizacao.codigoAtual

    private fun ajustarBotao() {
        val p = publicada
        val (t, principal) = when {
            Atualizacao.ocupado -> "Baixando…" to false
            p == null -> "Conferir de novo" to false
            !temNova() -> "Conferir de novo" to false
            Atualizacao.precisaLiberarOrigem(this) -> "Permitir e atualizar" to true
            else -> "Atualizar agora para ${p.nome}" to true
        }
        botao.text = t
        botao.setTextColor(if (principal) Color.BLACK else Color.WHITE)
        botao.background = caixa(if (principal) amarelo else Color.parseColor("#1F1F1F"), if (principal) amarelo else linha, 14)
        botao.alpha = if (Atualizacao.ocupado) .6f else 1f
    }

    private fun liberarBotao() { trilho.visibility = View.GONE; ajustarBotao() }

    private fun acaoBotao() {
        if (Atualizacao.ocupado) return
        if (!temNova()) { recado.visibility = View.GONE; conferir(); return }
        // 1ª vez num tablet sem proteção total: o Android pede para liberar o PagNow como origem de apps
        if (Atualizacao.precisaLiberarOrigem(this) && Build.VERSION.SDK_INT >= 26) {
            if (Quiosque.ligado) Quiosque.pausar(this)
            try { startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName"))) } catch (_: Throwable) {}
            mostrarRecado("Ligue \"Permitir desta fonte\" e volte com o botão Voltar do Android.", amarelo)
            return
        }
        // com proteção básica (tela fixada), a tela "Instalar" do Android só aparece com o quiosque em pausa
        if (Quiosque.ligado && !Quiosque.protecaoTotal()) Quiosque.pausar(this)
        recado.visibility = View.GONE
        trilho.visibility = View.VISIBLE; progresso(0)
        Atualizacao.instalar(this, ::progresso) { erro ->
            if (isFinishing) return@instalar
            if (erro != null) { liberarBotao(); mostrarRecado("Não atualizou: $erro", vermelho) }
            else {
                progresso(100); botao.text = "Instalando…"
                mostrarRecado(if (Quiosque.protecaoTotal()) "Instalando. O caixa fecha e abre de novo sozinho." else "Se aparecer a tela do Android, toque em \"Instalar\".", amarelo)
            }
        }
        ajustarBotao()
    }

    private fun progresso(p: Int) {
        val w = trilho.width
        (barra.layoutParams as FrameLayout.LayoutParams).width = if (p < 0) w / 3 else w * p / 100
        barra.requestLayout()
        botao.text = if (p < 0) "Baixando…" else if (p >= 100) "Instalando…" else "Baixando $p%"
    }

    private fun mostrarRecado(t: String, cor: Int) {
        recado.text = t; recado.setTextColor(cor); recado.visibility = if (t.isBlank()) View.GONE else View.VISIBLE
    }

    // ---------------------------------------------------------------- peças
    private fun texto(t: String, sp: Int, cor: Int, negrito: Boolean = false) = TextView(this).apply {
        text = t; setTextColor(cor); setTextSize(TypedValue.COMPLEX_UNIT_SP, sp.toFloat())
        if (negrito) typeface = Typeface.create("sans-serif", Typeface.BOLD)
        setLineSpacing(0f, 1.15f)
    }
    private fun caixa(cor: Int, borda: Int, raio: Int) = GradientDrawable().apply { setColor(cor); cornerRadius = dp(raio).toFloat(); setStroke(dp(1), borda) }
    private fun pilula(t: String, cor: Int) = TextView(this).apply {
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f); typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        setPadding(dp(12), dp(5), dp(12), dp(5)); pilula(this, t, cor)
    }
    private fun pilula(v: TextView, t: String, cor: Int) { v.text = t; v.setTextColor(cor); v.background = caixa(Color.TRANSPARENT, cor, 99) }

    private fun linhaValor(rotulo: String, valor: String) = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
        minimumHeight = dp(56)
        addView(texto(rotulo, 16, cinza), LinearLayout.LayoutParams(0, -2, 1f))
        addView(texto(valor, 18, Color.WHITE, true).apply { gravity = Gravity.END })
    }
}
