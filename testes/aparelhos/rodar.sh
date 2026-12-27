#!/usr/bin/env bash
# Liga um aparelho virtual, instala o app e roda o roteiro. Usado pelo GitHub (aparelhos.yml).
#   rodar.sh <id do aparelhos.json> <pasta com app.apk e teste.apk> <pasta de saída>
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); ID=$1; APKS=$2; SAIDA=$3; mkdir -p "$SAIDA"
campo() { jq -r --arg id "$ID" --arg c "$1" '.[]|select(.id==$id)|.[$c]//empty' "$AQUI/aparelhos.json"; }
API=$(campo api); TELA=$(campo tela); DPI=$(campo dpi); RAM=$(campo ram); TIPO=$(campo tipo); LETRA=$(campo letra)
jq --arg id "$ID" '.[]|select(.id==$id)' "$AQUI/aparelhos.json" > "$SAIDA/aparelho.json"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
IMG="system-images;android-$API;google_apis;x86_64"
sdkmanager --install emulator platform-tools "$IMG" > "$SAIDA/sdk.log" 2>&1 < <(yes 2>/dev/null) || { tail -20 "$SAIDA/sdk.log"; exit 1; }
echo no | avdmanager create avd -n ap -k "$IMG" --force > /dev/null
CFG=$(find "$HOME/.android/avd" "$HOME/.config/.android/avd" -path '*ap.avd/config.ini' 2>/dev/null | head -1 || true)
[ -n "$CFG" ] || { echo "Não achei a configuração do aparelho virtual"; exit 1; }
sed -i -E '/^(hw\.lcd\.(width|height|density)|hw\.ramSize|hw\.keyboard) ?=/d' "$CFG"
{ echo "hw.lcd.width=${TELA%x*}"; echo "hw.lcd.height=${TELA#*x}"; echo "hw.lcd.density=$DPI"; echo "hw.ramSize=$RAM"; echo "hw.keyboard=yes"; } >> "$CFG"
export ANDROID_AVD_HOME; ANDROID_AVD_HOME=$(dirname "$(dirname "$CFG")")
emulator -avd ap -no-window -gpu swiftshader_indirect -no-snapshot -noaudio -no-boot-anim -camera-back none -camera-front emulated -memory "$RAM" -cores 4 > "$SAIDA/emulador.log" 2>&1 &
timeout 120 adb wait-for-device
for _ in $(seq 1 120); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 3; done
[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ] || { echo "O aparelho virtual não ligou"; tail -30 "$SAIDA/emulador.log"; exit 1; }
sleep 10
S() { adb shell "$@"; }
S wm size "$TELA"; S wm density "$DPI"
if [ -n "$LETRA" ]; then S settings put system font_scale "$LETRA"; fi
S settings put secure immersive_mode_confirmations confirmed
S settings put global hide_error_dialogs 1
# como na loja com o leitor ligado: ele conta como teclado físico, então o teclado da tela não abre
S settings put secure show_ime_with_hard_keyboard 0
for a in window_animation_scale transition_animation_scale animator_duration_scale; do S settings put global $a 0; done
# os serviços do Google reiniciam sozinhos logo depois de ligar e o Android fecha junto quem os usa
S pm disable-user --user 0 com.google.android.gms > /dev/null || true
# sem eles, as Configurações do Android abrem sozinhas pedindo para religar
S pm disable-user --user 0 com.google.android.settings.intelligence > /dev/null 2>&1 || true
# sem teclado de tela: no emulador ele abria sozinho por cima do caixa e mudava as teclas do leitor simulado
for t in $(adb shell ime list -s -a | tr -d '\r'); do S pm disable-user --user 0 "${t%%/*}" > /dev/null || true; done
echo "Teclados ligados: $(adb shell ime list -s | tr -d '\r' | tr '\n' ' ')"
S input keyevent 82
# sem internet: nada sai do aparelho virtual. O teste confere isso de novo antes de abrir o app.
for _ in 1 2 3 4 5 6; do adb root > /dev/null 2>&1 || true; sleep 4; timeout 60 adb wait-for-device; [ "$(S id -u | tr -d '\r')" = 0 ] && break; done
S iptables -w 10 -I OUTPUT ! -o lo -j REJECT; S ip6tables -w 10 -I OUTPUT ! -o lo -j REJECT
for f in app teste; do for t in 1 2 3; do adb install -r -g "$APKS/$f.apk" && break; [ $t = 3 ] && exit 1; sleep 10; done; done
sleep 5; adb logcat -c || true
timeout 600 adb shell am instrument -w -e tipo "$TIPO" br.com.beep.caixa.test/androidx.test.runner.AndroidJUnitRunner | tee "$SAIDA/instrumento.log" || true
adb logcat -d -b crash > "$SAIDA/quedas.log" || true
grep -A25 'br.com.beep' "$SAIDA/quedas.log" | head -60 || true
adb logcat -d -t 20000 > "$SAIDA/logcat.log" || true
adb exec-out tar c -C /data/data/br.com.beep.caixa/files teste | tar x -C "$SAIDA" --strip-components=1 || true
adb emu kill > /dev/null || true
[ -f "$SAIDA/resultado.json" ] || { echo "O app fechou antes de terminar"; grep -E 'beep|lowmemorykiller|AndroidRuntime|dying' "$SAIDA/logcat.log" | tail -40; exit 1; }
jq -r '"Janela do app: \(.janela // "?") · WebView \(.webview)"' "$SAIDA/resultado.json"
jq -r '.apps[]?|"\(.nome): \(.feitos|length) etapas, \(.problemas|length) problemas",(.problemas[]|"  - "+.),(.avisos[]?|"  (aviso) "+.)' "$SAIDA/resultado.json"
# o que o campo do leitor recebeu em cada leitura, número a número
jq -r '.apps[]?|.leituras[]?|"  (leitura) "+.' "$SAIDA/resultado.json"
# quem abriu tela por cima do app durante o teste (só telas que não são do PagNow)
telas_de_fora() { grep -E 'START u[0-9]+ ' "$SAIDA/logcat.log" | grep -v 'cmp=br.com.beep' | cut -c1-260 | tail -8; }
if jq -e '[.apps[]?|.avisos[]?]|length>0' "$SAIDA/resultado.json" > /dev/null; then echo "Telas abertas por outros apps:"; telas_de_fora || true; fi
jq -e '.ok' "$SAIDA/resultado.json" > /dev/null
