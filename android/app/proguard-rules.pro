# PagNow: regras do R8 (o resto do app é embaralhado)

# Ponte com a página do caixa (window.BeepNativo): os nomes dos métodos precisam ficar iguais
-keepattributes JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# SDK da maquininha PagBank (PlugPag) usa reflexão e código nativo
-keep class br.com.uol.pagseguro.** { *; }
-dontwarn br.com.uol.pagseguro.**

# Mantém número de linha nos erros (sem o nome original dos arquivos)
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute PagNow
