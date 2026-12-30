// NEO-6M: shows our position on the phone and shares it with the other node.
#pragma once

void gpsBegin();
void gpsLoop();
void gpsFromPeer(const char *text);  // a position heard over LoRa
