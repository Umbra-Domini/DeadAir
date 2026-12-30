#include "web.h"

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <LittleFS.h>
#include <WiFi.h>

#if !__has_include("secrets.h")
#error "Create firmware/src/secrets.h with: #define WIFI_PASS \"your password\""
#endif
#include "secrets.h"
#include "chat.h"
#include "settings.h"

static_assert(sizeof(WIFI_PASS) >= 9, "WIFI_PASS must be at least 8 characters");

static AsyncWebServer server(80);
static AsyncWebSocket ws("/ws");

// The socket runs on its own task, so messages wait here for loop().
struct Frame {
  uint16_t len;
  char data[700];  // room for 100 bytes of text after JSON escaping
};
static QueueHandle_t inbox;
static const char *const AP_NAME = NODE_A ? "DeadAir-A" : "DeadAir-B";
static uint8_t apChannel;
static uint32_t changeAt;

static void onSocket(AsyncWebSocket *, AsyncWebSocketClient *, AwsEventType type,
                     void *arg, uint8_t *data, size_t len) {
  if (type != WS_EVT_DATA) return;
  AwsFrameInfo *info = (AwsFrameInfo *)arg;
  bool whole = info->final && info->index == 0 && info->len == len;
  static Frame in;
  if (!whole || info->opcode != WS_TEXT || len > sizeof(in.data)) return;
  in.len = len;
  memcpy(in.data, data, len);
  xQueueSend(inbox, &in, 0);
}

void webPoll() {
  static Frame frame;
  if (!inbox) return;
  while (xQueueReceive(inbox, &frame, 0) == pdTRUE) chatFromPhone(frame.data, frame.len);
  ws.cleanupClients();
  // wait a second so the phone gets the reply before WiFi moves
  if (cfg.nowChannel == apChannel) return;
  if (!changeAt) changeAt = millis();
  if (millis() - changeAt < 1000) return;
  apChannel = cfg.nowChannel;
  changeAt = 0;
  WiFi.softAP(AP_NAME, WIFI_PASS, apChannel);
}

void webSend(const JsonDocument &doc) {
  if (!inbox || !ws.count()) return;
  String out;
  serializeJson(doc, out);
  ws.textAll(out);
}

bool webBegin() {
  if (!LittleFS.begin() || !LittleFS.exists("/index.html")) {
    Serial.println("Web app missing. Run the uploadfs command.");
    return false;
  }

  const char *name = AP_NAME;
  WiFi.mode(WIFI_AP);
  apChannel = cfg.nowChannel;
  if (!WiFi.softAP(name, WIFI_PASS, apChannel)) {
    Serial.println("WiFi FAILED");
    return false;
  }

  inbox = xQueueCreate(8, sizeof(Frame));
  ws.onEvent(onSocket);
  server.addHandler(&ws);
  server.serveStatic("/", LittleFS, "/").setDefaultFile("index.html");
  server.begin();
  Serial.printf("WiFi %s, open http://%s\n", name, WiFi.softAPIP().toString().c_str());
  return true;
}
