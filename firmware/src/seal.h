// AES-GCM for everything sent over the radio, with a key made from the passphrase.
#pragma once
#include <stddef.h>
#include <stdint.h>

void sealBegin();                          // loads the saved key
void sealSetPass(const char *pass);        // empty turns encryption off
bool sealOn();
// Both return the output length, or 0 on failure. Without a key they just copy.
size_t sealWrap(const uint8_t *in, size_t n, uint8_t *out, size_t max);
size_t sealOpen(const uint8_t *in, size_t n, uint8_t *out, size_t max);
