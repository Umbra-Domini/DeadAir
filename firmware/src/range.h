// Range test: pings the other node and reports signal strength to the phone.
#pragma once
#include "link.h"

void rangeStart(int count, uint32_t intervalMs);
void rangeStop();
void rangeLoop();
void rangePong(const LinkEvent &ev);
