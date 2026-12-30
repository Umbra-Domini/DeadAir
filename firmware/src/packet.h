// DeadAir packet: magic, sender, type, id (2 bytes), text.
#pragma once
#include <stddef.h>
#include <stdint.h>

const uint8_t PACKET_MAGIC = 0xDA;
const size_t PACKET_HEADER = 5;
const size_t PACKET_MAX_TEXT = 100;
const size_t PACKET_MAX = PACKET_HEADER + PACKET_MAX_TEXT;
const size_t WIRE_MAX = PACKET_MAX + 29;  // room for encryption

enum PacketType : uint8_t { PKT_MSG = 1, PKT_ACK = 2, PKT_BEAT = 3, PKT_POS = 4, PKT_PING = 5, PKT_PONG = 6 };

struct Packet {
  uint8_t sender;
  uint8_t type;
  uint16_t id;
  char text[PACKET_MAX_TEXT + 1];
};

// Returns bytes written, or 0 if the packet is invalid.
size_t packetEncode(const Packet &p, uint8_t *out, size_t max);
bool packetDecode(const uint8_t *data, size_t len, Packet &p);
