#!/usr/bin/env bash
# PagNow · Prevenção: instala o Frigate e a ponte PagNow neste computador (Ubuntu ou Debian).
# Uso (no terminal do computador da loja):
#   curl -fsSL https://app.pagnow.com.br/cameras/instalar.sh | sudo bash
# Rodar de novo é seguro: troca o código, as câmeras ou atualiza, sem apagar gravações.
set -euo pipefail
BASE="${PAGNOW_BASE:-https://app.pagnow.com.br/cameras}"
DIR=/opt/pagnow-cameras
TTY=/dev/tty
verde(){ printf '\033[1;32m%s\033[0m\n' "$*"; }
aviso(){ printf '\033[1;33m%s\033[0m\n' "$*"; }
perg(){ local r; read -r -p "$1" r < "$TTY"; printf '%s' "$r"; }
segredo(){ local r; read -r -s -p "$1" r < "$TTY"; echo > "$TTY"; printf '%s' "$r"; }

[ "$(id -u)" = 0 ] || { echo "Rode com sudo: curl -fsSL $BASE/instalar.sh | sudo bash"; exit 1; }
verde "PagNow · Prevenção · instalação das câmeras"

if ! command -v docker >/dev/null 2>&1; then
  aviso "Instalando o Docker (uma vez só, alguns minutos)…"
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null 2>&1 || true

mkdir -p "$DIR"/config "$DIR"/gravacoes "$DIR"/dados
cd "$DIR"
curl -fsSL "$BASE/ponte.py" -o ponte.py
curl -fsSL "$BASE/docker-compose.yml" -o docker-compose.yml

echo
echo "1) Código de ativação: Painel do PagNow › Prevenção › Câmeras › Ligar câmeras nesta loja."
CODIGO="$(perg 'Código (ex.: ABCD-EFGH): ' | tr -d ' ')"
NOVO_CODIGO=1
if [ -z "$CODIGO" ] && [ -f dados/estado.json ]; then NOVO_CODIGO=0; aviso "Sem código novo: mantenho a ligação atual."; fi

echo
echo "2) Câmeras Intelbras (iM3, iM4, iM5). No app Mibo: engrenagem › Avançado › Redes › desligar IP dinâmico e anotar o IP;"
echo "   a chave de acesso está em Etiqueta do dispositivo."
N="$(perg 'Quantas câmeras? [2]: ')"; N="${N:-2}"
[[ "$N" =~ ^[1-8]$ ]] || { echo "Use um número de 1 a 8"; exit 1; }

ENV="PAGNOW_FN=https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/cameras"$'\n'
[ "$NOVO_CODIGO" = 1 ] && ENV+="CODIGO=$CODIGO"$'\n'
CAMS=""
for i in $(seq 1 "$N"); do
  echo
  NOME="$(perg "Nome da câmera $i (ex.: entrada, geladeira) [camera_$i]: ")"
  NOME="$(printf '%s' "${NOME:-camera_$i}" | iconv -f utf-8 -t ascii//TRANSLIT 2>/dev/null | tr 'A-Z ' 'a-z_' | tr -cd 'a-z0-9_')"
  [ -n "$NOME" ] || NOME="camera_$i"
  IP="$(perg "IP da câmera $i (ex.: 192.168.0.50): ")"
  [[ "$IP" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] || { echo "IP inválido"; exit 1; }
  SENHA="$(segredo "Chave de acesso da câmera $i (não aparece ao digitar): ")"
  ENV+="FRIGATE_CAM${i}_IP=$IP"$'\n'"FRIGATE_CAM${i}_SENHA=$SENHA"$'\n'
  CAMS+="  $NOME:
    ffmpeg:
      inputs:
        - path: rtsp://admin:{FRIGATE_CAM${i}_SENHA}@{FRIGATE_CAM${i}_IP}:554/cam/realmonitor?channel=1&subtype=1
          roles: [detect]
        - path: rtsp://admin:{FRIGATE_CAM${i}_SENHA}@{FRIGATE_CAM${i}_IP}:554/cam/realmonitor?channel=1&subtype=0
          roles: [record]
    detect:
      width: 640
      height: 360
      fps: 5
"
done
umask 077
printf '%s' "$ENV" > .env

if [ ! -f config/config.yml ] || [ "$(perg 'Refazer a configuração das câmeras (zonas desenhadas serão perdidas)? [s/N]: ')" = "s" ]; then
cat > config/config.yml <<CFG
# PagNow · Prevenção. Só detecta "pessoa"; sem reconhecimento facial e sem placas (LGPD).
mqtt:
  enabled: false
detectors:
  cpu1:
    type: cpu
    num_threads: 2
objects:
  track: [person]
face_recognition:
  enabled: false
lpr:
  enabled: false
semantic_search:
  enabled: false
record:
  enabled: true
  retain:
    days: 1
    mode: motion
  alerts:
    retain:
      days: 7
  detections:
    retain:
      days: 7
snapshots:
  enabled: true
  retain:
    default: 7
cameras:
$CAMS
CFG
fi

aviso "Baixando e ligando o Frigate e a ponte PagNow (na primeira vez demora)…"
docker compose pull -q
docker compose up -d --force-recreate

echo "Conferindo a ligação com o PagNow…"
for _ in $(seq 1 24); do
  sleep 5
  if [ -f dados/estado.json ] && grep -q '"token"' dados/estado.json; then
    # o código já foi usado: tira do arquivo
    sed -i '/^CODIGO=/d' .env
    verde "Pronto. Este computador está ligado ao PagNow ($(sed -n 's/.*"loja": *"\([^"]*\)".*/\1/p' dados/estado.json))."
    echo "Desenhe as zonas (entrada, geladeira, prateleira, caixa) em http://localhost:5000 neste computador."
    echo "Ver o que a ponte está fazendo: sudo docker logs -f pagnow-ponte"
    exit 0
  fi
done
aviso "O Frigate subiu, mas a ponte ainda não falou com o PagNow. Veja: sudo docker logs pagnow-ponte"
exit 1
