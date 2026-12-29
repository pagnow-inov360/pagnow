#!/bin/sh
# Refaz mbedtls-wasm.ts. Uso: montar.sh <pasta do mbedTLS 3.6.x oficial> <executável do zig 0.13>
# mbedTLS: https://github.com/Mbed-TLS/mbedtls/releases (conferir o sha256; o da 3.6.8 é
# bc54b818e87f49c0b3281dd85d24adaede0e63b4e822e3fbd49c005a38b9595b)
set -e
D=$(cd "$(dirname "$0")" && pwd); S=$1; Z=$2; W=$(mktemp)
"$Z" cc -target wasm32-wasi -mexec-model=reactor -Os -flto -DMBEDTLS_USER_CONFIG_FILE='"ajustes.h"' \
  -I"$D" -I"$S/include" -I"$S/library" "$S"/library/*.c "$D/ponte.c" -Wl,--strip-all -o "$W"
{ echo "// Gerado por montar.sh a partir de ponte.c e do mbedTLS 3.6.8 (Apache-2.0). Não editar à mão."
  printf 'export const WASM_B64 = "'; base64 -w0 "$W"; echo '";'; } > "$D/mbedtls-wasm.ts"
