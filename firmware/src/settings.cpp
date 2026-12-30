#include "settings.h"

#include <Arduino.h>
#include <Preferences.h>
#include <string.h>

#include "config.h"
#include "espnow.h"
#include "link.h"
#include "radio.h"
#include "seal.h"

Settings cfg;
static Preferences prefs;

void settingsBegin() {
  prefs.begin("deadair", false);
  strcpy(cfg.node, NODE_A ? "NODE-A1" : "NODE-B2");
  if (prefs.isKey("node")) prefs.getString("node", cfg.node, sizeof(cfg.node));
  cfg.channel = prefs.getUChar("channel", 1);
  cfg.power = prefs.getUChar("power", LORA_POWER);
  cfg.sf = prefs.getUChar("sf", LORA_SF);
  cfg.alert = prefs.getBool("alert", true);
  cfg.espnow = prefs.getBool("espnow", true);
  cfg.nowChannel = prefs.getUChar("nch", 1);
  cfg.nowPower = prefs.getUChar("npow", 20);
  cfg.nowLr = false;  // off after a restart, in case the phone cannot connect
  sealBegin();
}

void settingsApply() {
  float mhz = LORA_FREQ + (cfg.channel - 1) * 0.2f;
  int8_t dbm = cfg.power > 17 ? 17 : cfg.power;  // the SX1278 does not accept 18
  radioUseEspNow(cfg.espnow);  // before anything is sent
  int state = radioApply(mhz, cfg.sf, dbm);
  espnowConfig(cfg.nowPower, cfg.nowLr);
  linkSetName(cfg.node);
  Serial.printf("Link: %s\n", cfg.espnow ? "ESP-NOW" : "LoRa");
  Serial.printf("%s: %.3f MHz, SF%u, %d dBm, code %d\n", cfg.node, mhz, cfg.sf, dbm, state);
}

bool settingsFromPhone(const JsonDocument &doc) {
  const char *node = doc["node"] | "";
  int channel = doc["channel"] | 0, power = doc["power"] | 0, sf = doc["sf"] | 0;
  size_t n = strlen(node);
  if (!n || n >= sizeof(cfg.node) || channel < 1 || channel > 8) return false;
  if (power != 5 && power != 12 && power != 18) return false;
  if (sf != 7 && sf != 9 && sf != 12) return false;
  int nch = doc["now_channel"] | (int)cfg.nowChannel;
  int npow = doc["now_power"] | (int)cfg.nowPower;
  if (nch < 1 || nch > 11 || (npow != 8 && npow != 14 && npow != 20)) return false;
  cfg.nowChannel = nch;  // web.cpp moves the access point
  cfg.nowPower = npow;
  cfg.nowLr = doc["now_lr"] | cfg.nowLr;
  prefs.putUChar("nch", cfg.nowChannel);
  prefs.putUChar("npow", cfg.nowPower);
  if (doc["pass"].is<const char *>()) sealSetPass(doc["pass"].as<const char *>());
  strcpy(cfg.node, node);
  const char *link = doc["link"] | "";
  if (!strcmp(link, "lora") || !strcmp(link, "espnow")) cfg.espnow = !strcmp(link, "espnow");
  prefs.putBool("espnow", cfg.espnow);
  cfg.channel = channel;
  cfg.power = power;
  cfg.sf = sf;
  prefs.putString("node", cfg.node);
  prefs.putUChar("channel", cfg.channel);
  prefs.putUChar("power", cfg.power);
  prefs.putUChar("sf", cfg.sf);
  settingsApply();
  return true;
}

void settingsSetAlert(bool on) {
  if (on == cfg.alert) return;
  cfg.alert = on;
  prefs.putBool("alert", on);
}
