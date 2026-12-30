#include "espnow.h"

#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <string.h>

#include "packet.h"

struct Heard {
  uint8_t len;
  uint8_t data[WIRE_MAX];
  int8_t rssi, noise;
};

static const uint8_t EVERYONE[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
static QueueHandle_t inbox;
static volatile int8_t lastRssi, lastNoise;
static bool ready, powerChanged;
static uint8_t power = 20;

static void applyRadio() {
  if (!ready) return;
  // normal modes only, so phones can always see the WiFi
  esp_wifi_set_protocol(WIFI_IF_AP, WIFI_PROTOCOL_11B | WIFI_PROTOCOL_11G | WIFI_PROTOCOL_11N);
  // leave the radio at its default unless a lower power was chosen
  if (power == 20 && !powerChanged) return;
  powerChanged = true;
  esp_wifi_set_max_tx_power(power * 4);  // units of 0.25 dBm
}

void espnowConfig(uint8_t dbm, bool) {  // long range hides the WiFi from phones
  power = dbm;
  applyRadio();
}

// The receive callback has no signal strength, so read it from the raw frame.
static void onFrame(void *buf, wifi_promiscuous_pkt_type_t type) {
  if (type != WIFI_PKT_MGMT) return;
  const wifi_promiscuous_pkt_t *p = (const wifi_promiscuous_pkt_t *)buf;
  const uint8_t *f = p->payload;
  // action frame, vendor category, Espressif id: that is ESP-NOW
  if (f[0] != 0xD0 || f[24] != 127 || f[25] != 0x18 || f[26] != 0xFE || f[27] != 0x34) return;
  lastRssi = p->rx_ctrl.rssi;
  lastNoise = p->rx_ctrl.noise_floor;
}

static void onData(const uint8_t *, const uint8_t *data, int len) {
  if (len <= 0 || len > (int)WIRE_MAX) return;
  Heard h;
  h.len = len;
  memcpy(h.data, data, len);
  h.rssi = lastRssi;
  h.noise = lastNoise;
  xQueueSend(inbox, &h, 0);
}

void espnowBegin() {
  if (WiFi.getMode() == WIFI_MODE_NULL) WiFi.mode(WIFI_AP);
  inbox = xQueueCreate(8, sizeof(Heard));
  if (!inbox || esp_now_init() != ESP_OK) {
    Serial.println("ESP-NOW FAILED");
    return;
  }
  esp_now_peer_info_t peer = {};
  memcpy(peer.peer_addr, EVERYONE, 6);
  peer.ifidx = WIFI_IF_AP;  // channel 0 means the access point's channel
  if (esp_now_add_peer(&peer) != ESP_OK) {
    Serial.println("ESP-NOW FAILED");
    return;
  }
  esp_now_register_recv_cb(onData);
  wifi_promiscuous_filter_t filter = {};
  filter.filter_mask = WIFI_PROMIS_FILTER_MASK_MGMT;
  esp_wifi_set_promiscuous_filter(&filter);
  esp_wifi_set_promiscuous_rx_cb(onFrame);
  esp_wifi_set_promiscuous(true);
  ready = true;
  applyRadio();
}

int espnowSend(const uint8_t *data, size_t len) {
  if (!ready) return -1;
  return esp_now_send(EVERYONE, data, len) == ESP_OK ? 0 : -1;
}

bool espnowReceive(uint8_t *data, size_t max, size_t &len, float &rssi, float &snr) {
  Heard h;
  if (!ready || xQueueReceive(inbox, &h, 0) != pdTRUE || h.len > max) return false;
  len = h.len;
  memcpy(data, h.data, len);
  rssi = h.rssi;
  snr = h.rssi - h.noise;
  return true;
}
