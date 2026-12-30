// Settings chosen in the web app, saved on the node.
#pragma once
#include <ArduinoJson.h>

struct Settings {
  char node[13];
  uint8_t channel, power, sf;
  bool alert;
  bool espnow;  // false means LoRa
  uint8_t nowChannel, nowPower;  // ESP-NOW: 1 to 11, dBm
  bool nowLr;                    // ESP-NOW long range
};
extern Settings cfg;

void settingsBegin();
void settingsApply();                                // sends them to the radio and link
bool settingsFromPhone(const JsonDocument &doc);     // handles "cfg"
void settingsSetAlert(bool on);
