// Reliable messaging: ack, retry, duplicates and peer heartbeat.
#pragma once
#include "packet.h"

enum LinkEventType { EV_NONE, EV_MSG, EV_ACK, EV_RETRY, EV_FAIL, EV_PEER_UP, EV_PEER_DOWN, EV_POS, EV_PONG };

struct LinkEvent {
  LinkEventType type;
  uint16_t id;
  uint8_t attempt;  // retry number, 1 to 3
  char text[PACKET_MAX_TEXT + 1];
  float rssi, snr;
};

void linkBegin(uint8_t myId);
bool linkSend(const char *text);  // false if busy or too long
bool linkBusy();
bool linkSendPosition(const char *text);  // no ack; false if busy
bool linkSendPing(uint16_t id);          // the other node replies; false if busy
void linkSetName(const char *name);  // sent to the other node in heartbeats
const char *linkPeerName();          // empty until heard
// True if the other node is online. rssi is 0 and age 0 until it is heard.
bool linkPeer(float &rssi, uint32_t &age);
LinkEventType linkPoll(LinkEvent &ev);
