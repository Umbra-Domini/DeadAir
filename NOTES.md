
## Step 1.1 (blink both boards)
- Done: firmware/platformio.ini, firmware/src/main.cpp (both new)
- Decisions and known issues: LED on GPIO 48, port /dev/ttyACM0, platform espressif32@6.9.0, pin library versions when each is added
- Next: 1.2 (radio detect)

## Step 1.2 (radio detect)
- Done: firmware/src/config.h (new), main.cpp, platformio.ini
- Next: 1.3

## Step 1.3 (first message)
- Done: radio.h, radio.cpp (new), main.cpp, platformio.ini. TEST passed, -40 dBm, SNR 13.5
- Decisions and known issues: flash with -e nodeA or -e nodeB. Web app offers 18 dBm but the SX1278 library won't accept 18, clamp to 17 in step 3.3
- Next: 2.1 (packets)

## Step 2.1 (packets)
- Done: packet.h, packet.cpp, test_main.cpp (new), radio.h, radio.cpp, main.cpp, platformio.ini. TEST passed, 3 unit tests and radio check
- Next: 2.2 (ack and retry)

## Step 2.2 (Ack and retry)
- Done: firmware/src/link.h, link.cpp (new), main.cpp (replaced)
- Decisions and known issues: 3 retries then FAILED, duplicates ignored, heartbeat for peer online. Fix1: link.cpp changed for the board's older compiler. Tested on both boards.
- Next: 3.1 (Serve the app)

## Step 3.1 (Serve the app)
- Done: web.h, web.cpp, copy_web.sh (new), main.cpp, platformio.ini
- Decisions and known issues: WiFi password lives in firmware/src/secrets.h, never send it. Run uploadfs and upload as separate commands
- Next: 3.2 (Chat over LoRa)

## Step 3.2 (Chat over LoRa)
- Done: chat.h, chat.cpp (new), main.cpp, web.h, web.cpp, link.h, link.cpp, platformio.ini. TEST passed, phone to phone with ACK
- Decisions and known issues: up to 8 messages queue while one is sending. No history yet, so a message can ACK with no phone open on the other side. Retrying a FAILED message could show it twice
- Next: 3.3 (History and settings)

## Step 3.3 (History and settings)
- Done: store.*, settings.* (new), chat.cpp, link.*, radio.*, main.cpp. All checks passed
- Decisions and known issues: fix1, new message alert is a 10 s green blink. Passphrase does nothing until 5.1. uploadfs erases history
- Next: 4.1 (GPS)

## Step 4.1 (GPS)
- Done: gps.h, gps.cpp (new), config.h, link.*, main.cpp, platformio.ini. fix1 adds GPS logging
- Decisions and known issues: NOT fully tested. 11 satellites in view indoors, no fix. Retest outside for LOCAL and PEER. Positions are sent unencrypted
- Next: 4.2 (range test)

## Handoff (maps, 5.1, next features)
- Done: map (6.1 to 6.3) working outside. 5.1 encryption and satellites seen/signal flashed.
- Long range removed: it hid the Wi-Fi from phones. Do not re-add.
- Not confirmed yet: encryption with a wrong passphrase, range test result.
- Next: route highlighting on the map, then small photos over ESP-NOW. Add both to the playbook first.

## Handoff: steps 7.1 (route) and 7.2 (photos)
- Flashed/working: map, encryption, satellite info (seen outside).
- 7.1 route highlighting: built, my confirmation of it on the real map not recorded.
- 7.2 photos: FAILS. Photo did not reassemble, history showed 50/50 saved.
- To check: did both boards get the new firmware (upload, not only uploadfs)? Are photo pieces (~P) being saved to history?
- Long range removed because it hid the Wi-Fi. Do not re-add.

## Step 7.2 fix2 (clearer photos)
- Done: photo.js, chat.js, main.cpp, chat.cpp, chat.h, playbook
- Encryption: wrong passphrase on one node blocks messages, matching passphrase works
- Next: check photo quality and send time
