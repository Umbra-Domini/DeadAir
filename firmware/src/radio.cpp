#include "radio.h"
#include <SPI.h>
#include <RadioLib.h>
#include "config.h"
#include "espnow.h"

static SX1278 radio = new Module(LORA_NSS, LORA_DIO0, LORA_RST, RADIOLIB_NC, SPI);
static volatile bool packetFlag = false;

static bool useNow = true;

void radioUseEspNow(bool on) { useNow = on; }

static void IRAM_ATTR onPacket() { packetFlag = true; }

int radioBegin() {
  SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_NSS);
  int state = radio.begin(LORA_FREQ, LORA_BW, LORA_SF, LORA_CR,
                          LORA_SYNC, LORA_POWER, LORA_PREAMBLE);
  if (state != RADIOLIB_ERR_NONE) return state;
  state = radio.setCRC(true);
  if (state != RADIOLIB_ERR_NONE) return state;
  radio.setPacketReceivedAction(onPacket);
  return radio.startReceive();
}

int radioSend(const uint8_t *data, size_t len) {
  if (useNow) return espnowSend(data, len);
  int state = radio.transmit(data, len);
  packetFlag = false;  // sending also raises DIO0
  radio.startReceive();
  return state;
}

bool radioReceive(uint8_t *data, size_t max, size_t &len, float &rssi, float &snr) {
  if (useNow) return espnowReceive(data, max, len, rssi, snr);
  if (!packetFlag) return false;
  packetFlag = false;
  len = radio.getPacketLength();
  bool fits = len <= max;
  int state = fits ? radio.readData(data, len) : RADIOLIB_ERR_PACKET_TOO_LONG;
  rssi = radio.getRSSI();
  snr = radio.getSNR();
  radio.startReceive();
  return state == RADIOLIB_ERR_NONE;
}

int radioApply(float mhz, uint8_t sf, int8_t dbm) {
  if (useNow) {
    radio.sleep();  // LoRa stays quiet in ESP-NOW mode
    packetFlag = false;
    return 0;
  }
  radio.standby();
  int state = radio.setFrequency(mhz);
  if (state == RADIOLIB_ERR_NONE) state = radio.setSpreadingFactor(sf);
  if (state == RADIOLIB_ERR_NONE) state = radio.setOutputPower(dbm);
  packetFlag = false;
  int listening = radio.startReceive();
  return state != RADIOLIB_ERR_NONE ? state : listening;
}

uint32_t radioAirtimeMs(size_t len) {
  return useNow ? 5 : radio.getTimeOnAir(len) / 1000;
}
