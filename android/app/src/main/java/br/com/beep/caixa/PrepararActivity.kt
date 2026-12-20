package br.com.beep.caixa

import android.app.role.RoleManager
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity

/**
 * "Preparar este tablet": confere, um por um, os ajustes do Android que fazem o caixa voltar sozinho numa loja
 * sem funcionário (o Android fechou o app de madrugada para atualizar o WebView, a bateria acabou, o tablet reiniciou)
 * e abre a tela certa do Android para cada um. O Android não deixa nenhum app ligar estes ajustes sozinho:
 * quem instala toca uma vez em cada. A lista se atualiza ao voltar de cada tela do Android.
 *
 * Abre sozinha na primeira vez que o app abre num tablet novo (quiosque nunca configurado), depois de ligar o
 * quiosque e pela área do responsável (com PIN). Nunca aparece para o cliente com o quiosque ligado.
 */
class PrepararActivity : AppCompatActivity() {
    private val amarelo = Color.parseColor("#FFD60A")
    private val fundo = Color.parseColor("#0B0B0B")
    private val cartao = Color.parseColor("#151515")
    private val linha = Color.parseColor("#2A2A2A")
    private val cinza = Color.parseColor("#A1A1AA")
    private val verde = Color.parseColor("#4ADE80")

    private lateinit var palco: FrameLayout

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.statusBarColor = fundo
        window.navigationBarColor = fundo
        palco = FrameLayout(this).apply { setBackgroundColor(fundo) }
        setContentView(palco)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { voltarAoCaixa() }
        })
        Diag.log("preparar tablet: aberta (faltam: ${Quiosque.ajustesFaltando().joinToString().ifEmpty { "nada" }})")
    }

    // volta de cada tela do Android: confere de novo
    override fun onResume() { super.onResume(); desenhar() }

    private fun voltarAoCaixa() {
        startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
        finish()
    }

    /** Abre uma tela do Android. Com o quiosque ligado, solta a trava por alguns minutos (ela volta sozinha). */
    private fun abrir(i: Intent, reserva: Intent? = null) {
        if (Quiosque.ligado && !Quiosque.emPausa()) Quiosque.pausar(this)
        try { startActivity(i) } catch (_: Throwable) {
            try { if (reserva != null) startActivity(reserva) } catch (_: Throwable) {}
        }
    }

    private fun desenhar() {
        palco.removeAllViews()
        val scroll = ScrollView(this).apply { isFillViewport = true; isVerticalScrollBarEnabled = false }
        val externo = LinearLayout(this).apply { gravity = Gravity.CENTER_HORIZONTAL; orientation = LinearLayout.VERTICAL; setPadding(dp(24), dp(32), dp(24), dp(32)) }
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        externo.addView(col, LinearLayout.LayoutParams(minOf(dp(560), resources.displayMetrics.widthPixels - dp(48)), -2))
        scroll.addView(externo)
        palco.addView(scroll, FrameLayout.LayoutParams(-1, -1))

        val total = Quiosque.protecaoTotal()
        val quiosque = Quiosque.ligado
        val semPin = !Quiosque.temPinAndroid()
        // Android Go: a chave "sobrepor" não existe; o app de início faz o caixa voltar
        val semChave = !total && Quiosque.semSobreposicao()
        val inicio = total || Quiosque.inicioPadrao()
        val sobrepor = total || Quiosque.podeAbrirSozinho() || (semChave && inicio)
        val bateria = Quiosque.bateriaLivre()
        val feitos = listOf(quiosque, semPin, sobrepor, inicio, bateria).count { it }
        val pronto = feitos == 5

        val cab = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        cab.addView(texto("Preparar este tablet", 28, Color.WHITE, true), LinearLayout.LayoutParams(0, -2, 1f))
        cab.addView(pilula(if (pronto) "Pronto" else "$feitos de 5", if (pronto) verde else amarelo))
        col.addView(cab)
        col.addView(texto(
            if (pronto) "Tudo certo. Se o Android fechar o app, faltar energia ou o tablet reiniciar, o caixa volta sozinho."
            else "Loja sem funcionário: com estes 5 ajustes o caixa volta sozinho se o Android fechar o app, faltar energia ou o tablet reiniciar. Toque em cada um e volte para esta tela.",
            15, cinza).apply { setPadding(0, dp(6), 0, 0) })

        passo(col, 1, "Modo quiosque ligado", quiosque,
            "Prende o tablet no caixa e só sai com o PIN. Ligue na área do responsável ou pelo Painel › Caixas › Quiosque.",
            null, null)

        passo(col, 2, "Sem PIN do Android", semPin,
            "Com PIN, senha ou desenho no Android, o tablet para na tela de desbloqueio depois de reiniciar e o caixa não abre. O PIN do quiosque já protege o caixa. Em Bloqueio de tela, escolha \"Nenhum\".",
            "Abrir bloqueio de tela") { abrir(Intent(Settings.ACTION_SECURITY_SETTINGS), Intent(Settings.ACTION_SETTINGS)) }

        if (total) cartaoTotal(col, true)

        if (!total) {
            val p3 = if (semChave) passo(col, 3, "Caixa volta sozinho", sobrepor,
                "Este tablet é Android Go e não tem a chave \"sobrepor a outros apps\". Aqui quem traz o caixa de volta é o PagNow como app de início: faça o passo 4 e este fica pronto junto. Para travar de verdade, use a proteção total (abaixo).",
                null, null)
            else passo(col, 3, "Caixa volta sozinho", sobrepor,
                "Ligue \"Permitir sobreposição a outros apps\" para o PagNow. Se a chave estiver cinza (Android 13 ou mais novo): toque em \"Liberar a chave cinza\", depois no ⋮ do canto e em \"Permitir configurações restritas\", e volte aqui.",
                "Permitir sobreposição") {
                abrir(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
            }
            // APK instalado fora da Play Store: no Android 13+ a chave fica cinza até liberar nas informações do app
            if (!sobrepor && !semChave && Build.VERSION.SDK_INT >= 33) p3.addView(botao("Liberar a chave cinza", false) {
                abrir(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
            })

            passo(col, 4, "PagNow como app de início", inicio,
                if (quiosque) "Quando o Android fecha o app ou o tablet liga, ele abre a tela inicial. Com o PagNow como tela inicial, abre direto no caixa. Escolha \"PagNow\" e confirme."
                else "Ligue o modo quiosque primeiro (passo 1). Depois escolha \"PagNow\" como app de início.",
                if (quiosque) "Escolher o app de início" else null) { pedirInicio() }
        }

        passo(col, if (total) 3 else 5, "Bateria sem restrição", bateria,
            "Sem restrição, o Android não fecha o PagNow para economizar bateria. Toque em \"Permitir\".",
            "Liberar bateria") {
            abrir(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")),
                Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
        }

        if (!total) cartaoTotal(col, false)

        col.addView(texto(
            "Instalação física: tablet ligado direto no carregador original, sem hub, e leitor de código de barras por Bluetooth.",
            13, cinza).apply { setPadding(0, dp(18), 0, 0) })
        col.addView(botao(if (pronto) "Voltar ao caixa" else "Terminar depois", pronto) { voltarAoCaixa() }
            .also { (it.layoutParams as LinearLayout.LayoutParams).topMargin = dp(20) })
        col.addView(texto("PagNow ${BuildConfig.VERSION_NAME}", 12, Color.parseColor("#52525B")).apply { gravity = Gravity.CENTER; setPadding(0, dp(18), 0, 0) },
            LinearLayout.LayoutParams(-1, -2))
    }

    /**
     * As duas opções ficam lado a lado (pedido de Tom 20/12): a preparação acima (proteção básica, qualquer tablet) e a
     * proteção total (o PagNow vira dono do tablet). A total não se liga pelo app: o Android só aceita com o tablet zerado
     * (QR) ou pelo computador (cabo USB), sem conta Google. Aqui o tablet diz se aceita e como fazer.
     */
    private fun cartaoTotal(col: LinearLayout, ligada: Boolean) {
        val aceita = Quiosque.aceitaTotal()
        val b = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(16), dp(16), dp(16))
            background = caixa(cartao, if (ligada) Color.parseColor("#1F4D2E") else linha, 18)
        }
        val topo = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        topo.addView(texto("Proteção total", 18, Color.WHITE, true), LinearLayout.LayoutParams(0, -2, 1f))
        topo.addView(pilula(if (ligada) "Ligada" else if (aceita) "Opcional" else "Não aceita", if (ligada) verde else cinza))
        b.addView(topo)
        val txt = when {
            ligada -> "O PagNow é o dono deste tablet: a barra do Android some, o botão de desligar não abre o menu, ninguém zera o tablet pelos Ajustes, o app atualiza sozinho e o caixa volta sozinho depois de qualquer queda."
            !aceita -> "O fabricante tirou este recurso do Android deste tablet. Ele fica na proteção básica, com os ajustes acima."
            else -> "Mais segura que a básica: a barra do Android some, o botão de desligar não abre o menu, o app atualiza sozinho e o caixa volta sozinho (também em tablet Android Go). O Android só deixa ligar de dois jeitos, sempre com o tablet sem conta Google:\n\n" +
                "1. Pelo computador, sem zerar: ligue o tablet no computador com o cabo USB e rode o arquivo \"PagNow-protecao-total\".\n" +
                "2. Com o tablet zerado: na tela de boas-vindas, toque 6 vezes no mesmo lugar e leia o QR de preparo do PagNow.\n\n" +
                "Depois de ligada, esta tela mostra \"Ligada\"."
        }
        b.addView(texto(txt, 14, cinza).apply { setPadding(0, dp(8), 0, 0) })
        col.addView(b, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(16) })
    }

    /** Android 10+: a janela do próprio Android "Usar o PagNow como app de início?". Antes disso, a tela de apps padrão. */
    private fun pedirInicio() {
        Quiosque.habilitarInicio(true)
        if (Build.VERSION.SDK_INT >= 29) {
            val rm = getSystemService(RoleManager::class.java)
            if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_HOME) && !rm.isRoleHeld(RoleManager.ROLE_HOME)) {
                if (Quiosque.ligado && !Quiosque.emPausa()) Quiosque.pausar(this)
                try { startActivityForResult(rm.createRequestRoleIntent(RoleManager.ROLE_HOME), REQ_INICIO); return } catch (_: Throwable) {}
            }
        }
        abrir(Intent(Settings.ACTION_HOME_SETTINGS), Intent(Settings.ACTION_SETTINGS))
    }

    @Deprecated("startActivityForResult basta aqui: uma tela só, sem fragmentos")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_INICIO) {
            Diag.log("preparar tablet: app de início ${if (Quiosque.inicioPadrao()) "PagNow" else "não escolhido"}")
            // a janela do Android às vezes não aparece (alguns tablets): cai na tela de apps padrão
            if (!Quiosque.inicioPadrao()) abrir(Intent(Settings.ACTION_HOME_SETTINGS), Intent(Settings.ACTION_SETTINGS))
        }
    }

    // ---------------------------------------------------------------- peças (mesmo visual da área do responsável)
    private fun passo(pai: LinearLayout, n: Int, titulo: String, ok: Boolean, txt: String, rotulo: String?, acao: (() -> Unit)?): LinearLayout {
        val b = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(16), dp(16), dp(16)); background = caixa(cartao, if (ok) linha else Color.parseColor("#4A3F0A"), 18)
        }
        val topo = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        topo.addView(TextView(this).apply {
            text = if (ok) "✓" else n.toString(); gravity = Gravity.CENTER
            setTextColor(if (ok) Color.BLACK else amarelo); setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; if (ok) setColor(verde) else { setColor(Color.TRANSPARENT); setStroke(dp(2), amarelo) } }
        }, LinearLayout.LayoutParams(dp(28), dp(28)).apply { rightMargin = dp(12) })
        topo.addView(texto(titulo, 18, Color.WHITE, true), LinearLayout.LayoutParams(0, -2, 1f))
        topo.addView(texto(if (ok) "Feito" else "Falta", 14, if (ok) verde else amarelo, true))
        b.addView(topo)
        if (!ok) {
            b.addView(texto(txt, 14, cinza).apply { setPadding(dp(40), dp(8), 0, 0) })
            if (rotulo != null && acao != null) b.addView(botao(rotulo, true, acao))
        }
        pai.addView(b, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(16) })
        return b
    }

    private fun texto(t: String, sp: Int, cor: Int, negrito: Boolean = false) = TextView(this).apply {
        text = t; setTextColor(cor); setTextSize(TypedValue.COMPLEX_UNIT_SP, sp.toFloat())
        if (negrito) typeface = Typeface.create("sans-serif", Typeface.BOLD)
        setLineSpacing(0f, 1.15f)
    }

    private fun caixa(cor: Int, borda: Int, raio: Int) = GradientDrawable().apply {
        setColor(cor); cornerRadius = dp(raio).toFloat(); setStroke(dp(1), borda)
    }

    private fun botao(t: String, principal: Boolean, acao: () -> Unit) = TextView(this).apply {
        text = t; gravity = Gravity.CENTER; setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
        typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        setTextColor(if (principal) Color.BLACK else Color.WHITE)
        background = caixa(if (principal) amarelo else Color.parseColor("#1F1F1F"), if (principal) amarelo else linha, 14)
        isClickable = true
        setOnClickListener { acao() }
        layoutParams = LinearLayout.LayoutParams(-1, dp(54)).apply { topMargin = dp(12) }
    }

    private fun pilula(t: String, cor: Int) = TextView(this).apply {
        text = t; setTextColor(cor); setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
        typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        setPadding(dp(12), dp(5), dp(12), dp(5))
        background = caixa(Color.TRANSPARENT, cor, 99)
    }

    companion object { private const val REQ_INICIO = 41 }
}
