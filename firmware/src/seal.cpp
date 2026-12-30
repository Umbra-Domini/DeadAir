#include "seal.h"

#include <Arduino.h>
#include <Preferences.h>
#include <mbedtls/gcm.h>
#include <mbedtls/md.h>
#include <mbedtls/pkcs5.h>
#include <string.h>

// sealed frame: mark, 12 byte random nonce, ciphertext, 16 byte tag
static const uint8_t MARK = 0xDB;
static const size_t IV = 12, TAG = 16, EXTRA = 1 + IV + TAG;
static mbedtls_gcm_context gcm;
static bool on;
static Preferences store;

static void useKey(const uint8_t *key) {
  on = mbedtls_gcm_setkey(&gcm, MBEDTLS_CIPHER_ID_AES, key, 128) == 0;
}

void sealBegin() {
  mbedtls_gcm_init(&gcm);
  store.begin("seal", false);
  uint8_t key[16];
  if (store.isKey("key") && store.getBytes("key", key, 16) == 16) useKey(key);
}

void sealSetPass(const char *pass) {
  on = false;
  if (!pass[0]) {
    store.remove("key");
    return;
  }
  uint8_t key[16];
  mbedtls_md_context_t md;
  mbedtls_md_init(&md);
  bool ok = mbedtls_md_setup(&md, mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), 1) == 0 &&
            mbedtls_pkcs5_pbkdf2_hmac(&md, (const uint8_t *)pass, strlen(pass),
                                      (const uint8_t *)"DeadAir-v1", 10, 10000, 16, key) == 0;
  mbedtls_md_free(&md);
  if (!ok) return;
  store.putBytes("key", key, 16);  // the passphrase itself is not saved
  useKey(key);
}

bool sealOn() { return on; }

size_t sealWrap(const uint8_t *in, size_t n, uint8_t *out, size_t max) {
  if (n + (on ? EXTRA : 0) > max) return 0;
  if (!on) {
    memcpy(out, in, n);
    return n;
  }
  out[0] = MARK;
  esp_fill_random(out + 1, IV);
  if (mbedtls_gcm_crypt_and_tag(&gcm, MBEDTLS_GCM_ENCRYPT, n, out + 1, IV, NULL, 0, in,
                                out + 1 + IV, TAG, out + 1 + IV + n) != 0) return 0;
  return n + EXTRA;
}

size_t sealOpen(const uint8_t *in, size_t n, uint8_t *out, size_t max) {
  if (!on) {
    if (n > max) return 0;
    memcpy(out, in, n);
    return n;
  }
  if (n <= EXTRA || in[0] != MARK || n - EXTRA > max) return 0;
  size_t len = n - EXTRA;
  if (mbedtls_gcm_auth_decrypt(&gcm, len, in + 1, IV, NULL, 0, in + 1 + IV + len, TAG,
                               in + 1 + IV, out) != 0) return 0;
  return len;
}
