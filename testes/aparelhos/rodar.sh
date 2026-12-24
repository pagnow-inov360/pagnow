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
for a in window_animation_scale transition_animation_scale animator_duration_scale; do S settings put global $a 0; done
S input keyevent 82
# sem internet: o teste confere isso de novo antes de abrir o app
S svc wifi disable; S svc data disable
for f in app teste; do for t in 1 2 3; do adb install -r -g "$APKS/$f.apk" && break; [ $t = 3 ] && exit 1; sleep 10; done; done
sleep 5; adb logcat -c || true
timeout 600 adb shell am instrument -w -e tipo "$TIPO" br.com.beep.caixa.test/androidx.test.runner.AndroidJUnitRunner | tee "$SAIDA/instrumento.log" || true
adb logcat -d -b crash > "$SAIDA/quedas.log" || true
adb logcat -d -t 3000 > "$SAIDA/logcat.log" || true
adb exec-out run-as br.com.beep.caixa tar c -C files teste | tar x -C "$SAIDA" --strip-components=1 || true
adb emu kill > /dev/null || true
[ -f "$SAIDA/resultado.json" ] || { echo "O app fechou antes de terminar"; exit 1; }
jq -r '.apps[]?|"\(.nome): \(.feitos|length) etapas, \(.problemas|length) problemas",(.problemas[]|"  - "+.)' "$SAIDA/resultado.json"
jq -e '.ok' "$SAIDA/resultado.json" > /dev/null
