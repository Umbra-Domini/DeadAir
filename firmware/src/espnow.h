// ESP-NOW: board to board over the built-in 2.4 GHz radio.
#pragma once
#include <Arduino.h>

void espnowBegin();  // call after WiFi has started
void espnowConfig(uint8_t dbm, bool longRange);
int espnowSend(const uint8_t *data, size_t len);  // 0 means OK
bool espnowReceive(uint8_t *data, size_t max, size_t &len, float &rssi, float &snr);
