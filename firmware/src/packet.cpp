#include "packet.h"
#include <string.h>

static bool validType(uint8_t t) { return t >= PKT_MSG && t <= PKT_PONG; }

size_t packetEncode(const Packet &p, uint8_t *out, size_t max) {
  size_t n = strnlen(p.text, PACKET_MAX_TEXT + 1);
  if (!validType(p.type) || n > PACKET_MAX_TEXT || max < PACKET_HEADER + n) return 0;
  out[0] = PACKET_MAGIC;
  out[1] = p.sender;
  out[2] = p.type;
  out[3] = p.id & 0xFF;
  out[4] = p.id >> 8;
  memcpy(out + PACKET_HEADER, p.text, n);
  return PACKET_HEADER + n;
}

bool packetDecode(const uint8_t *data, size_t len, Packet &p) {
  if (len < PACKET_HEADER || len > PACKET_MAX) return false;
  if (data[0] != PACKET_MAGIC || !validType(data[2])) return false;
  p.sender = data[1];
  p.type = data[2];
  p.id = data[3] | (data[4] << 8);
  size_t n = len - PACKET_HEADER;
  memcpy(p.text, data + PACKET_HEADER, n);
  p.text[n] = '\0';
  return true;
}
