/* Cliente TLS 1.2 (mbedTLS) para servidores que pedem o certificado no meio da conexão (renegociação).
   A rede fica do lado do JavaScript: rede_ler devolve -1 quando ainda não há dados. */
#include <string.h>
#include <stdlib.h>
#include "mbedtls/ssl.h"
#include "mbedtls/x509_crt.h"
#include "mbedtls/pk.h"
#include "mbedtls/platform_util.h"
#include "mbedtls/platform_time.h"
#include <time.h>

#define IMP(n) __attribute__((import_module("env"), import_name(n)))
#define EXP(n) __attribute__((export_name(n)))
IMP("rede_ler") int rede_ler(unsigned char *p, int n);
IMP("rede_gravar") int rede_gravar(const unsigned char *p, int n);
IMP("sorteio") void sorteio(unsigned char *p, int n);

static mbedtls_ssl_context ssl; static mbedtls_ssl_config conf;
static mbedtls_x509_crt ca, cert; static mbedtls_pk_context chave;

mbedtls_ms_time_t mbedtls_ms_time(void) { return (mbedtls_ms_time_t) time(NULL) * 1000; }
static int rng(void *c, unsigned char *p, size_t n) { (void) c; sorteio(p, (int) n); return 0; }
static int ler(void *c, unsigned char *p, size_t n) { (void) c; int r = rede_ler(p, (int) n); return r == -1 ? MBEDTLS_ERR_SSL_WANT_READ : r; }
static int gravar(void *c, const unsigned char *p, size_t n) { (void) c; return rede_gravar(p, (int) n); }

EXP("reservar") void *reservar(int n) { return malloc(n); }
EXP("soltar") void soltar(void *p, int n) { if (p) { mbedtls_platform_zeroize(p, n); free(p); } }

/* textos PEM terminados em zero; o tamanho inclui o zero */
EXP("iniciar") int iniciar(const char *host, const unsigned char *pca, int nca, const unsigned char *pc, int nc, const unsigned char *pk, int nk) {
  int r;
  mbedtls_ssl_init(&ssl); mbedtls_ssl_config_init(&conf);
  mbedtls_x509_crt_init(&ca); mbedtls_x509_crt_init(&cert); mbedtls_pk_init(&chave);
  if ((r = mbedtls_x509_crt_parse(&ca, pca, nca)) < 0) return r;
  if ((r = mbedtls_x509_crt_parse(&cert, pc, nc)) != 0) return r;
  if ((r = mbedtls_pk_parse_key(&chave, pk, nk, NULL, 0, rng, NULL)) != 0) return r;
  if ((r = mbedtls_ssl_config_defaults(&conf, MBEDTLS_SSL_IS_CLIENT, MBEDTLS_SSL_TRANSPORT_STREAM, MBEDTLS_SSL_PRESET_DEFAULT)) != 0) return r;
  mbedtls_ssl_conf_authmode(&conf, MBEDTLS_SSL_VERIFY_REQUIRED);
  mbedtls_ssl_conf_ca_chain(&conf, &ca, NULL);
  mbedtls_ssl_conf_rng(&conf, rng, NULL);
  mbedtls_ssl_conf_renegotiation(&conf, MBEDTLS_SSL_RENEGOTIATION_ENABLED);
  /* só a renegociação segura (RFC 5746) */
  mbedtls_ssl_conf_legacy_renegotiation(&conf, MBEDTLS_SSL_LEGACY_NO_RENEGOTIATION);
  if ((r = mbedtls_ssl_conf_own_cert(&conf, &cert, &chave)) != 0) return r;
  if ((r = mbedtls_ssl_setup(&ssl, &conf)) != 0) return r;
  if ((r = mbedtls_ssl_set_hostname(&ssl, host)) != 0) return r;
  mbedtls_ssl_set_bio(&ssl, NULL, gravar, ler, NULL);
  return 0;
}
EXP("aperto") int aperto(void) { return mbedtls_ssl_handshake(&ssl); }
EXP("enviar") int enviar(const unsigned char *p, int n) { return mbedtls_ssl_write(&ssl, p, n); }
EXP("receber") int receber(unsigned char *p, int n) { return mbedtls_ssl_read(&ssl, p, n); }
EXP("conferencia") int conferencia(void) { return (int) mbedtls_ssl_get_verify_result(&ssl); }
EXP("encerrar") void encerrar(void) {
  mbedtls_ssl_close_notify(&ssl); mbedtls_ssl_free(&ssl); mbedtls_ssl_config_free(&conf);
  mbedtls_x509_crt_free(&ca); mbedtls_x509_crt_free(&cert); mbedtls_pk_free(&chave);
}
