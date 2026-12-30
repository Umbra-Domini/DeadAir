// The last 50 messages, kept in flash so they survive a restart.
#pragma once
#include <ArduinoJson.h>

enum MsgStatus : uint8_t { ST_SENT, ST_ACK, ST_FAIL, ST_SEEN };

void storeBegin();
void storeAdd(const char *id, const char *text, bool mine, uint32_t ts, int rssi, int snr);
bool storeStatus(const char *id, MsgStatus status);  // false if id is unknown
void storeSeen();                                    // delivered messages are now seen
void storeClear();
void storeFill(JsonDocument &doc);  // builds the "hist" message
void storeLoop();                   // writes changes to flash
