// Send and receive bytes over the Ra-02.
#pragma once
#include <Arduino.h>

void radioUseEspNow(bool on);  // which radio send and receive use
int radioBegin();  // 0 means OK
int radioSend(const uint8_t *data, size_t len);
bool radioReceive(uint8_t *data, size_t max, size_t &len, float &rssi, float &snr);
int radioApply(float mhz, uint8_t sf, int8_t dbm);  // 0 means OK
uint32_t radioAirtimeMs(size_t len);
