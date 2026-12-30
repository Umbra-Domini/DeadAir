// Pins and radio settings. Matches section 3.1 of the playbook.
#pragma once

#define LED_PIN 48

#define LORA_SCK 12
#define LORA_MISO 13
#define LORA_MOSI 11
#define LORA_NSS 10
#define LORA_RST 9
#define LORA_DIO0 14

#define LORA_FREQ 433.175  // MHz, channel 1
#define LORA_BW 125.0      // kHz
#define LORA_SF 9
#define LORA_CR 5          // coding rate 4/5
#define LORA_SYNC 0x12
#define LORA_POWER 5       // dBm, bench testing
#define LORA_PREAMBLE 8

#define GPS_RX 18  // from the GPS TX pin
#define GPS_TX 17  // to the GPS RX pin
