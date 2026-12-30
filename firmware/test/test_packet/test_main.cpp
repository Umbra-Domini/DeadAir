#include <string.h>
#include <unity.h>
#include "../../src/packet.h"

void setUp() {}
void tearDown() {}

void test_round_trip() {
  Packet in = {1, PKT_MSG, 0x1234, "On my way"}, out;
  uint8_t buf[PACKET_MAX];
  size_t n = packetEncode(in, buf, sizeof(buf));
  TEST_ASSERT_EQUAL(PACKET_HEADER + 9, n);
  TEST_ASSERT_TRUE(packetDecode(buf, n, out));
  TEST_ASSERT_EQUAL(0x1234, out.id);
  TEST_ASSERT_EQUAL_STRING("On my way", out.text);
}

void test_max_text() {
  Packet in = {1, PKT_MSG, 1, ""}, out;
  memset(in.text, 'x', PACKET_MAX_TEXT);
  in.text[PACKET_MAX_TEXT] = '\0';
  uint8_t buf[PACKET_MAX];
  TEST_ASSERT_EQUAL(PACKET_MAX, packetEncode(in, buf, sizeof(buf)));
  TEST_ASSERT_TRUE(packetDecode(buf, PACKET_MAX, out));
}

void test_bad_input() {
  Packet out;
  uint8_t junk[] = {0x00, 1, PKT_MSG, 0, 0};
  uint8_t badType[] = {PACKET_MAGIC, 1, 99, 0, 0};
  TEST_ASSERT_FALSE(packetDecode(junk, sizeof(junk), out));
  TEST_ASSERT_FALSE(packetDecode(badType, sizeof(badType), out));
  TEST_ASSERT_FALSE(packetDecode(junk, 2, out));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_round_trip);
  RUN_TEST(test_max_text);
  RUN_TEST(test_bad_input);
  return UNITY_END();
}
