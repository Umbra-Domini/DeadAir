#include "range.h"

#include <Arduino.h>
#include <ArduinoJson.h>
#include <math.h>

#include "radio.h"
#include "web.h"

static bool running, waiting;
static int total, sent;
static uint16_t baseId;
static uint32_t every, pingAt;

static void report(const LinkEvent *ev) {
  JsonDocument doc;
  doc["t"] = "rt";
  doc["n"] = sent;
  if (ev) {  // left out when no reply came back
    doc["rssi"] = (int)lroundf(ev->rssi);
    doc["snr"] = (int)lroundf(ev->snr);
    Serial.printf("Ping %d: %.0f dBm, SNR %.1f\n", sent, ev->rssi, ev->snr);
  } else {
    Serial.printf("Ping %d: no reply\n", sent);
  }
  webSend(doc);
  waiting = false;
}

void rangeStart(int count, uint32_t intervalMs) {
  total = constrain(count, 1, 100);
  // never shorter than a ping and its reply need on air
  uint32_t least = 2 * radioAirtimeMs(PACKET_HEADER) + 800;
  every = max<uint32_t>(constrain(intervalMs, 1000u, 10000u), least);
  baseId = esp_random();  // so a late reply from an old test is ignored
  sent = 0;
  waiting = false;
  running = true;
  pingAt = millis() - every;  // first ping right away
  Serial.printf("Range test: %d pings\n", total);
}

void rangeStop() { running = false; }

void rangePong(const LinkEvent &ev) {
  if (running && waiting && ev.id == (uint16_t)(baseId + sent)) report(&ev);
}

void rangeLoop() {
  if (!running || millis() - pingAt < every) return;
  if (waiting) report(nullptr);
  if (sent >= total) {
    running = false;
    JsonDocument doc;
    doc["t"] = "rt_done";
    webSend(doc);
    Serial.println("Range test done");
    return;
  }
  // if a chat message is on air, try again on the next pass
  if (!linkSendPing(baseId + sent + 1)) return;
  sent++;
  waiting = true;
  pingAt = millis();
}
