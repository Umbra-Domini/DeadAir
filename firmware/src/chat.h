// Chat between the phone (WebSocket JSON) and the other node (LoRa link).
#pragma once
#include "link.h"

void chatFromPhone(const char *json, size_t len);  // one message from the web app
void chatFromLink(const LinkEvent &ev);            // one result from linkPoll
bool chatSendingQuiet();                           // photo piece or read receipt on air
void chatLoop();                                   // sends queued messages, peer status
