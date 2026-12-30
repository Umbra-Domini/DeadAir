#include "gps.h"

#include <Arduino.h>
#include <ArduinoJson.h>
#include <TinyGPSPlus.h>

#include "config.h"
#include "link.h"
#include "web.h"

static const uint32_t PHONE_EVERY = 2000, PEER_EVERY = 30000, LOG_EVERY = 10000;
static TinyGPSPlus gps;
static TinyGPSCustom inView(gps, "GPGSV", 3);  // satellites the antenna can hear
static TinyGPSCustom snr[4] = {{gps, "GPGSV", 7}, {gps, "GPGSV", 11},
                               {gps, "GPGSV", 15}, {gps, "GPGSV", 19}};
static int best;  // strongest satellite since the last report, dB
static uint32_t phoneAt, peerAt, logAt;

static bool haveFix() { return gps.location.isValid() && gps.location.age() < 3000; }

void gpsBegin() {
  Serial1.setRxBufferSize(1024);  // sending over LoRa can hold up loop()
  Serial1.begin(9600, SERIAL_8N1, GPS_RX, GPS_TX);
}

static void sendLocal() {
  JsonDocument doc;
  doc["t"] = "gps";
  doc["src"] = "local";
  doc["fix"] = haveFix();
  if (gps.satellites.isValid()) doc["sats"] = gps.satellites.value();
  if (inView.isValid() && inView.age() < 5000) doc["view"] = atoi(inView.value());
  doc["snr"] = best;
  best = 0;
  if (haveFix()) {
    doc["lat"] = gps.location.lat();
    doc["lon"] = gps.location.lng();
    if (gps.altitude.isValid()) doc["alt"] = gps.altitude.meters();
    if (gps.hdop.isValid()) doc["hdop"] = gps.hdop.hdop();
  }
  webSend(doc);
}

void gpsFromPeer(const char *text) {
  double lat, lon;
  int alt, sats;
  if (sscanf(text, "%lf,%lf,%d,%d", &lat, &lon, &alt, &sats) != 4) return;
  JsonDocument doc;
  doc["t"] = "gps";
  doc["src"] = "peer";
  doc["fix"] = true;
  doc["lat"] = lat;
  doc["lon"] = lon;
  doc["alt"] = alt;
  doc["sats"] = sats;
  webSend(doc);
}

void gpsLoop() {
  while (Serial1.available()) {
    if (!gps.encode(Serial1.read())) continue;
    for (auto &s : snr)
      if (s.isUpdated()) best = max(best, atoi(s.value()));
  }

  if (millis() - phoneAt >= PHONE_EVERY) {
    phoneAt = millis();
    sendLocal();
  }
  if (haveFix() && millis() - peerAt >= PEER_EVERY) {
    char text[48];
    snprintf(text, sizeof(text), "%.6f,%.6f,%d,%d", gps.location.lat(), gps.location.lng(),
             (int)gps.altitude.meters(), (int)gps.satellites.value());
    // if a message is on air, try again on the next pass
    if (linkSendPosition(text)) peerAt = millis() + random(3000);
  }
  if (millis() - logAt >= LOG_EVERY) {
    logAt = millis();
    if (gps.charsProcessed() < 10)
      Serial.println("GPS: no data, check wiring (TX to 18)");
    else
      Serial.printf("GPS: %s, %s in view, %lu good / %lu bad lines\n",
                    haveFix() ? "fix" : "no fix yet", inView.isValid() ? inView.value() : "0",
                    (unsigned long)gps.passedChecksum(), (unsigned long)gps.failedChecksum());
  }
}
