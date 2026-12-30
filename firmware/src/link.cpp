#include "link.h"
#include <Arduino.h>
#include <string.h>
#include "radio.h"
#include "seal.h"

static const uint32_t ACK_MARGIN = 1200, BEAT_EVERY = 10000, PEER_TIMEOUT = 35000;
static const uint8_t MAX_RETRIES = 3;

static uint8_t me, tries, lastRxSender;
static bool pending, peerUp, haveRx;
static uint16_t nextId, lastRxId;
static uint32_t sentAt, waitMs, beatAt, seenAt;
static float peerRssi;
static Packet out;
static char myName[13], peerName[13];

static void transmit(const Packet &p) {
  uint8_t buf[PACKET_MAX];
  size_t n = packetEncode(p, buf, sizeof(buf));
  uint8_t wire[WIRE_MAX];
  if (n) n = sealWrap(buf, n, wire, sizeof(wire));
  if (n) radioSend(wire, n);
}

static void sendPending() {
  transmit(out);
  sentAt = millis();
  // slower speed presets need longer; jitter avoids repeat collisions
  waitMs = ACK_MARGIN + 3 * radioAirtimeMs(PACKET_HEADER) + random(500);
}

void linkBegin(uint8_t myId) {
  me = myId;
  nextId = esp_random();  // so a reboot does not reuse recent ids
  beatAt = 2000;
}

bool linkBusy() { return pending; }

bool linkSendPosition(const char *text) {
  if (pending || strlen(text) > PACKET_MAX_TEXT) return false;
  Packet p = {me, PKT_POS, 0, ""};
  strcpy(p.text, text);
  transmit(p);
  return true;
}

// Pings show the other node we are here, so heartbeats wait and do not collide.
static void holdBeat() { beatAt = millis() + BEAT_EVERY; }

bool linkSendPing(uint16_t id) {
  if (pending) return false;
  Packet p = {me, PKT_PING, id, ""};
  transmit(p);
  holdBeat();
  return true;
}

void linkSetName(const char *name) {
  strncpy(myName, name, sizeof(myName) - 1);
  beatAt = millis() + 500;  // tell the other node soon
}

const char *linkPeerName() { return peerName; }

bool linkPeer(float &rssi, uint32_t &age) {
  rssi = peerRssi;
  age = seenAt ? (millis() - seenAt) / 1000 : 0;
  return seenAt && millis() - seenAt < PEER_TIMEOUT;
}

bool linkSend(const char *text) {
  if (pending || strlen(text) > PACKET_MAX_TEXT) return false;
  out.sender = me;
  out.type = PKT_MSG;
  out.id = ++nextId;
  strcpy(out.text, text);
  pending = true;
  tries = 0;
  sendPending();
  return true;
}

LinkEventType linkPoll(LinkEvent &ev) {
  ev.type = EV_NONE;
  uint8_t buf[PACKET_MAX], wire[WIRE_MAX];
  size_t len;
  float rssi, snr;
  Packet in;

  if (radioReceive(wire, sizeof(wire), len, rssi, snr) &&
      packetDecode(buf, sealOpen(wire, len, buf, sizeof(buf)), in) && in.sender != me) {
    seenAt = millis();
    peerRssi = rssi;
    ev.rssi = rssi;
    ev.snr = snr;
    ev.id = in.id;
    if (in.type == PKT_BEAT && in.text[0] && strlen(in.text) < sizeof(peerName))
      strcpy(peerName, in.text);
    if (in.type == PKT_MSG) {
      Packet ack = {me, PKT_ACK, in.id, ""};
      transmit(ack);  // ack every copy, the last ack may have been lost
      if (!haveRx || in.id != lastRxId || in.sender != lastRxSender) {
        haveRx = true;
        lastRxId = in.id;
        lastRxSender = in.sender;
        strcpy(ev.text, in.text);
        ev.type = EV_MSG;
      }
    } else if (in.type == PKT_PING) {
      Packet pong = {me, PKT_PONG, in.id, ""};
      transmit(pong);
      holdBeat();
    } else if (in.type == PKT_PONG) {
      ev.type = EV_PONG;
    } else if (in.type == PKT_POS) {
      strcpy(ev.text, in.text);
      ev.type = EV_POS;
    } else if (in.type == PKT_ACK && pending && in.id == out.id) {
      pending = false;
      ev.type = EV_ACK;
    }
    if (ev.type != EV_NONE) return ev.type;
  }
  bool online = seenAt && millis() - seenAt < PEER_TIMEOUT;
  if (online != peerUp) {
    peerUp = online;
    return ev.type = online ? EV_PEER_UP : EV_PEER_DOWN;
  }
  if (pending && millis() - sentAt >= waitMs) {
    ev.id = out.id;
    if (tries < MAX_RETRIES) {
      ev.attempt = ++tries;
      sendPending();
      return ev.type = EV_RETRY;
    }
    pending = false;
    return ev.type = EV_FAIL;
  }
  if (!pending && millis() >= beatAt) {
    Packet beat = {me, PKT_BEAT, 0, ""};
    strcpy(beat.text, myName);
    transmit(beat);
    beatAt = millis() + BEAT_EVERY + random(1000);
  }
  return EV_NONE;
}
