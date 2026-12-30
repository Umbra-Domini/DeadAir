#include "chat.h"

#include <Arduino.h>
#include <ArduinoJson.h>
#include <math.h>
#include <string.h>

#include "range.h"
#include "seal.h"
#include "settings.h"
#include "store.h"
#include "web.h"

static const int QUEUE = 8;
static const size_t ID_MAX = 24;
struct Outgoing {
  char id[ID_MAX];
  char text[PACKET_MAX_TEXT + 1];
};

static Outgoing queued[QUEUE];
static int head, count;
static char current[ID_MAX];  // phone id of the message on air
static uint32_t epochBase, peerAt;
static char shownName[13];  // peer name the phone was last told
static uint32_t now() { return epochBase ? epochBase + millis() / 1000 : 0; }

static bool hidden(const char *t) { return !strncmp(t, "~P", 2) || !strcmp(t, "~R"); }  // not chat

static void sendStatus(const char *type, const char *id, int n = 0) {
  JsonDocument doc;
  doc["t"] = type;
  doc["id"] = id;
  if (n) doc["n"] = n;
  webSend(doc);
}

static void sendPeer() {
  float rssi;
  uint32_t age;
  JsonDocument doc;
  doc["t"] = "peer";
  doc["online"] = linkPeer(rssi, age);
  doc["age"] = age;
  if (rssi != 0) doc["rssi"] = (int)lroundf(rssi);
  webSend(doc);
  peerAt = millis();
}

static void sendState() {
  float rssi;
  uint32_t age;
  JsonDocument doc;
  doc["t"] = "state";
  strcpy(shownName, linkPeerName());
  doc["node"] = cfg.node;
  doc["channel"] = cfg.channel;
  doc["power"] = cfg.power;
  doc["sf"] = cfg.sf;
  doc["link"] = cfg.espnow ? "espnow" : "lora";
  doc["encrypted"] = sealOn();
  doc["now_channel"] = cfg.nowChannel;
  doc["now_power"] = cfg.nowPower;
  doc["now_lr"] = cfg.nowLr;
  doc["peer_name"] = shownName[0] ? shownName : (NODE_A ? "NODE-B2" : "NODE-A1");
  doc["peer_online"] = linkPeer(rssi, age);
  if (rssi != 0) doc["peer_rssi"] = (int)lroundf(rssi);
  webSend(doc);
  sendPeer();
}

static void queueMessage(const char *id, const char *text) {
  if (!id[0] || strlen(id) >= ID_MAX || !text[0]) return;
  if (count == QUEUE || strlen(text) > PACKET_MAX_TEXT) {
    sendStatus("fail", id);
    return;
  }
  Outgoing &slot = queued[(head + count++) % QUEUE];
  strcpy(slot.id, id);
  strcpy(slot.text, text);
  if (!hidden(text) && !storeStatus(id, ST_SENT)) storeAdd(id, text, true, now(), 0, 0);  // retry reuses the id
}
void chatFromPhone(const char *json, size_t len) {
  JsonDocument doc;
  if (deserializeJson(doc, json, len)) return;
  const char *type = doc["t"] | "";
  if (!strcmp(type, "hello")) {
    sendState();
    JsonDocument hist;
    storeFill(hist);
    webSend(hist);
  } else if (!strcmp(type, "time")) {
    uint32_t epoch = doc["epoch"] | 0UL;
    if (epoch) epochBase = epoch - millis() / 1000;
  } else if (!strcmp(type, "msg")) {
    queueMessage(doc["id"] | "", doc["text"] | "");
  } else if (!strcmp(type, "rt_start")) {
    rangeStart(doc["count"] | 30, doc["interval"] | 2000);
  } else if (!strcmp(type, "rt_stop")) {
    rangeStop();
  } else if (!strcmp(type, "alert")) {
    settingsSetAlert(doc["on"] | true);
  } else if (!strcmp(type, "hist_clear")) {
    storeClear();
  } else if (!strcmp(type, "cfg") && settingsFromPhone(doc)) {
    JsonDocument ok;
    ok["t"] = "cfg_ok";
    webSend(ok);
    sendState();  // also tells the app whether encryption is on
  }
}
void chatFromLink(const LinkEvent &ev) {
  if (ev.type == EV_MSG) {
    char id[24];
    snprintf(id, sizeof(id), "r%08lx", (unsigned long)esp_random());
    JsonDocument doc;
    doc["t"] = "msg";
    doc["id"] = id;
    doc["text"] = ev.text;
    if (now()) doc["ts"] = now();
    doc["rssi"] = (int)lroundf(ev.rssi);
    doc["snr"] = (int)lroundf(ev.snr);
    webSend(doc);
    if (!strcmp(ev.text, "~R")) storeSeen();
    if (!hidden(ev.text)) storeAdd(id, ev.text, false, now(), (int)lroundf(ev.rssi), (int)lroundf(ev.snr));
  } else if (ev.type == EV_ACK) {
    storeStatus(current, ST_ACK);
    sendStatus("ack", current);
  } else if (ev.type == EV_RETRY) {
    sendStatus("retry", current, ev.attempt);
  } else if (ev.type == EV_FAIL) {
    storeStatus(current, ST_FAIL);
    sendStatus("fail", current);
  } else if (ev.type == EV_PEER_UP || ev.type == EV_PEER_DOWN) {
    sendPeer();
  }
}
bool chatSendingQuiet() { return !strncmp(current, "ph", 2) || !strncmp(current, "rd", 2); }
void chatLoop() {
  if (count && !linkBusy()) {
    strcpy(current, queued[head].id);
    Serial.printf("Sending: %s\n", queued[head].text);
    linkSend(queued[head].text);
    head = (head + 1) % QUEUE;
    count--;
  }
  if (strcmp(shownName, linkPeerName())) sendState();
  if (millis() - peerAt >= 5000) sendPeer();
  storeLoop();
}
