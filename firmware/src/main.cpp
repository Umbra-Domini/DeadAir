// Step 4.2: chat, history, settings, GPS and range test.
#include <Arduino.h>
#include <string.h>
#include "chat.h"
#include "config.h"
#include "espnow.h"
#include "gps.h"
#include "link.h"
#include "radio.h"
#include "range.h"
#include "settings.h"
#include "store.h"
#include "web.h"

static int state = -1;
static const uint32_t ALERT_MS = 10000;  // how long a new message alert lasts
static uint32_t alertStart;
static bool alerting, ledOn;

static void flash(uint8_t r, uint8_t g, uint8_t b) {
  neopixelWrite(LED_PIN, r, g, b);
  delay(150);
  neopixelWrite(LED_PIN, 0, 0, 0);
  ledOn = false;
}

// Blinks green without stopping loop(), so the radio keeps working.
static void alertLoop() {
  if (!alerting) return;
  uint32_t age = millis() - alertStart;
  if (age >= ALERT_MS || !cfg.alert) alerting = false;
  bool on = alerting && (age / 300) % 2 == 0;
  if (on == ledOn) return;
  ledOn = on;
  neopixelWrite(LED_PIN, 0, on ? 80 : 0, 0);
}

void setup() {
  Serial.begin(115200);
  delay(500);
  settingsBegin();
  storeBegin();
  state = radioBegin();
  linkBegin(NODE_A ? 1 : 2);
  Serial.printf("Node %c, radio code %d\n", NODE_A ? 'A' : 'B', state);
  settingsApply();
  webBegin();
  espnowBegin();
  gpsBegin();
}

void loop() {
  webPoll();
  // a missing LoRa module must not stop ESP-NOW or the web app
  static uint32_t retryAt;
  if (state != 0 && !cfg.espnow && millis() - retryAt >= 5000) {
    retryAt = millis();
    Serial.printf("LoRa FAILED, code %d\n", state);
    flash(20, 0, 0);
    state = radioBegin();
    if (state == 0) settingsApply();
  }

  chatLoop();
  alertLoop();
  gpsLoop();
  rangeLoop();

  LinkEvent ev;
  switch (linkPoll(ev)) {
    case EV_MSG:
      Serial.printf("Got: %s | %.0f dBm | SNR %.1f\n", ev.text, ev.rssi, ev.snr);
      if (cfg.alert && strcmp(ev.text, "~R")) {  // a read receipt is not a new message
        alerting = true;  // long green blink
        alertStart = millis();
        ledOn = false;
      } else if (strncmp(ev.text, "~P", 2) && strcmp(ev.text, "~R")) {  // no pause for photo pieces
        flash(0, 0, 20);  // alert off: one short blue
      }
      break;
    case EV_ACK:
      Serial.println("ACK, delivered");
      if (!chatSendingQuiet()) flash(0, 20, 0);  // green = delivered, skipped for speed
      break;
    case EV_RETRY:
      Serial.printf("No ack, retry %u/3\n", ev.attempt);
      flash(20, 10, 0);  // yellow = retry
      break;
    case EV_FAIL:
      Serial.println("FAILED");
      flash(20, 0, 0);  // red = failed
      break;
    case EV_PEER_UP:
      Serial.println("Peer online");
      break;
    case EV_PEER_DOWN:
      Serial.println("Peer offline");
      break;
    case EV_POS:
      gpsFromPeer(ev.text);
      break;
    case EV_PONG:
      rangePong(ev);
      break;
    default:
      break;
  }
  chatFromLink(ev);
}
