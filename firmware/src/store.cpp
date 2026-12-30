#include "store.h"

#include <Arduino.h>
#include <LittleFS.h>
#include <string.h>

#include "packet.h"

static const int MAX_HIST = 50;
struct Record {
  char id[24];
  char text[PACKET_MAX_TEXT + 1];
  uint8_t mine, status;
  int16_t rssi, snr;
  uint32_t ts;
};
struct History {
  uint32_t magic;
  int32_t first, count;
  Record items[MAX_HIST];
};

static const uint32_t MAGIC = 0xDEADA101;
static History h;
static bool dirty;
static uint32_t dirtyAt;

static Record &at(int i) { return h.items[(h.first + i) % MAX_HIST]; }

static void changed() {
  dirty = true;
  dirtyAt = millis();
}

static void reset() {
  memset(&h, 0, sizeof(h));
  h.magic = MAGIC;
}

void storeBegin() {
  reset();
  if (!LittleFS.begin() || !LittleFS.exists("/hist.bin")) return;
  File f = LittleFS.open("/hist.bin", "r");
  bool ok = f && f.read((uint8_t *)&h, sizeof(h)) == sizeof(h);
  if (f) f.close();
  if (!ok || h.magic != MAGIC || h.first < 0 || h.first >= MAX_HIST ||
      h.count < 0 || h.count > MAX_HIST) {
    reset();
    return;
  }
  // anything still waiting when the power went off was never confirmed
  for (int i = 0; i < h.count; i++)
    if (at(i).mine && at(i).status == ST_SENT) at(i).status = ST_FAIL;
}

void storeAdd(const char *id, const char *text, bool mine, uint32_t ts, int rssi, int snr) {
  if (h.count == MAX_HIST) {
    h.first = (h.first + 1) % MAX_HIST;
    h.count--;
  }
  Record &r = at(h.count++);
  memset(&r, 0, sizeof(r));
  strncpy(r.id, id, sizeof(r.id) - 1);
  strncpy(r.text, text, sizeof(r.text) - 1);
  r.mine = mine;
  r.ts = ts;
  r.rssi = rssi;
  r.snr = snr;
  changed();
}

bool storeStatus(const char *id, MsgStatus status) {
  for (int i = h.count - 1; i >= 0; i--) {
    if (strcmp(at(i).id, id)) continue;
    at(i).status = status;
    changed();
    return true;
  }
  return false;
}

void storeSeen() {
  for (int i = 0; i < h.count; i++) {
    if (!at(i).mine || at(i).status != ST_ACK) continue;
    at(i).status = ST_SEEN;
    changed();
  }
}

void storeClear() {
  reset();
  changed();
}

void storeFill(JsonDocument &doc) {
  static const char *const NAMES[] = {"sent", "ack", "fail", "seen"};
  doc["t"] = "hist";
  JsonArray items = doc["items"].to<JsonArray>();
  for (int i = 0; i < h.count; i++) {
    const Record &r = at(i);
    JsonObject m = items.add<JsonObject>();
    m["id"] = r.id;
    m["text"] = r.text;
    m["mine"] = r.mine != 0;
    if (r.ts) m["ts"] = r.ts;
    if (r.mine) {
      m["status"] = NAMES[r.status <= ST_SEEN ? r.status : ST_FAIL];
    } else {
      m["rssi"] = r.rssi;
      m["snr"] = r.snr;
    }
  }
}

void storeLoop() {
  if (!dirty || millis() - dirtyAt < 500) return;
  dirty = false;
  File f = LittleFS.open("/hist.tmp", "w");
  if (!f) return;
  bool ok = f.write((const uint8_t *)&h, sizeof(h)) == sizeof(h);
  f.close();
  if (ok) LittleFS.rename("/hist.tmp", "/hist.bin");
}
