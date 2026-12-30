# DeadAir: Coding Playbook

An off-grid chat radio over ESP-NOW (LoRa is on the back burner): two ESP32-S3 nodes, each serving the DeadAir web app to a phone. Each step below is sized for one free Claude session.

# 0. How to use this file

Start every session in a new chat. Attach this playbook, NOTES.md, and only the files listed under the step's **Send** line. Then paste:

I am on Step X.Y. Follow section 0 of the playbook. Notes since last time:

## What the AI does every session
1. Read sections 1 to 3 and the named step. Never contradict them.
2. Build only that step. Do not start the next one or rewrite unrelated files.
3. If a needed file or earlier step is missing, ask for it before writing code.
4. Deliver changes exactly as described below.
5. Keep the reply short: the zip, the commands, what to check for **Done when**, next step number.
6. Keep every new code file under 150 lines. Split it if it grows.
7. Never guess a library API. If unsure, ask me to paste the docs.
8. If the step will not fit, finish a working half and say exactly what is left.

## How to give me files (every session)
- One zip named deadair-step-X.Y.zip. For a fix, deadair-step-X.Yfix1.zip and count up.
- Only new or changed files, each one complete.
- Paths start inside the deadair folder. No extra outer folder.
- Leave NOTES.md out of the zip.
- List each file with its full path and say **new** or **replaces existing**.
- Give the exact rm or mv command for any removed or renamed file.
- No GitHub for saving or snapshots.

## The routine, always in this order
I save the zip into the deadair folder and run commands from there.

1. Snapshot first (number of the last finished step):

```
mkdir -p ../snapshots
zip -r "../snapshots/deadair-step-X.Y-$(date +%Y%m%d-%H%M%S).zip" . -x '*.zip' 'firmware/.pio/*'
```

2. Unzip:

```
unzip -o deadair-step-X.Y.zip
```

3. After it works, delete the zip:

```
rm deadair-step-X.Y.zip
```

4. Add to the notes (appends, old notes stay):

```
cat >> NOTES.md <<'END'

## Step X.Y (name)
- Done: files changed
- Decisions and known issues
- Next: step number (name)
END
```

Tests are only run at the steps marked **TEST**. Other steps just need the Done when check.

# 1. Fixed decisions
- **Boards:** two ESP32-S3 N16R8, flashed one at a time from one laptop.
- **Radio (active):** ESP-NOW, using the ESP32-S3's built-in 2.4 GHz radio. No extra module. Range is limited and will not cover Surrey or Langley.
- **LoRa (back burner):** we concluded the Ra-02 module cannot be used in Canada. Do not power it or build on it unless I ask. Its old settings, kept for reference: Ra-02 (SX1278), 433.175 MHz for channel 1, 125 kHz bandwidth, coding rate 4/5, CRC on, preamble 8. These match js/state.js.
- **GPS:** NEO-6M over serial at 9600 baud. It needs open sky; a garage roof can block it.
- **Map:** offline OpenStreetMap data for Surrey, Langley City and Langley Township, stored on each node, with the OpenStreetMap credit shown. Not Google Maps.
- **Tooling:** PlatformIO, Arduino framework. Libraries: RadioLib, TinyGPSPlus, ESPAsyncWebServer, ArduinoJson. Pin exact versions in Step 1.1.
- **Web app:** stays where it is (vanilla JS). The node serves it from LittleFS and talks over WebSocket at /ws.
- **WiFi:** each node is its own access point (DeadAir-A, DeadAir-B). No internet needed.
- **One firmware** for both nodes. A build setting picks A or B.

# 2. Safety rules
Rules 1, 2, 4 and the LoRa part of 5 apply only if LoRa comes back.

1. Antenna attached before the Ra-02 is powered, every time.
2. Ra-02 runs on 3.3V only. Never 5V.
3. Unplug USB before changing any wire.
4. Bench tests use the lowest power (5 dBm).
5. Before outdoor range tests or encrypted messages, check ISED rules for 433 MHz in Canada. This is not yet confirmed to be allowed.
6. Never put the chat passphrase or WiFi password in a zip or a chat.

# 3. Shared definitions

## 3.1 Wiring (same on both nodes)
The Ra-02 table is for the parked LoRa module. ESP-NOW needs no wiring.

| Ra-02 pin | ESP32-S3 pin |
|---|---|
| 3.3V | 3V3 |
| GND | GND |
| SCK | GPIO 12 |
| MISO | GPIO 13 |
| MOSI | GPIO 11 |
| NSS (CS) | GPIO 10 |
| RST | GPIO 9 |
| DIO0 | GPIO 14 |

| NEO-6M pin | ESP32-S3 pin |
|---|---|
| VCC | 3V3 |
| GND | GND |
| TX | GPIO 18 (ESP receives) |
| RX | GPIO 17 (ESP sends) |

- Go by the labels printed on your boards, not the pin positions in a photo.
- Do not use GPIO 0, 3, 19, 20, 33 to 37, 43 to 46.
- A wide ESP32-S3 board can cover a whole breadboard. Use two breadboards side by side, or plug jumpers straight onto the headers.
- Soldering: heat pad and pin together, feed solder, then check no neighbours are bridged.

## 3.2 Folder structure

```
deadair/
  index.html  manifest.webmanifest  assets/  js/  styles/
  DEADAIR_PLAYBOOK.md  NOTES.md
  firmware/
    platformio.ini
    copy_web.sh      copies the web app into firmware/data/
    src/             main.cpp config.h radio.* packet.* web.* gps.* store.*
    test/            packet tests
```

## 3.3 WebSocket messages (from js/ws.js, js/mock.js)

Phone to node: time{epoch}, hello, alert{on}, msg{id,text}, rt_start{count,interval}, rt_stop, cfg{node,channel,freq,power,sf,pass?}, hist_clear

Node to phone: state{node,channel,power,sf,encrypted,peer_name,peer_online,peer_rssi}, hist{items}, msg{id,text,ts,rssi,snr}, ack{id}, retry{id,n}, fail{id}, peer{online,rssi,age}, gps{src,fix,lat,lon,alt,sats,hdop,acc,speed,ts}, rt{n,rssi,snr}, rt_done, cfg_ok

Photos use msg, with the text ~P|photo|part|parts|data (84 base64 characters of data per piece) and an id starting with ph. js/photo.js handles them, and the firmware does not save them to history.

The web app is the source of truth. Firmware matches it, not the other way round.

# 4. Steps
Steps written for LoRa (1.2, 1.3, and LoRa wording in later steps) are parked or now mean ESP-NOW. For radio files, send the ones in the current code.

## Phase 0: Setup
**0.1 Tools and notes**
Send: nothing.
Do: commands to install PlatformIO on my laptop, check the serial port, and create NOTES.md.
Done when: `pio --version` prints and a plugged-in board shows up.

## Phase 1: Boards
**1.1 Blink both boards**
Send: nothing.
Do: firmware/platformio.ini for 16MB flash and PSRAM, a blink and serial hello in main.cpp.
Done when: both boards blink or print hello.

**1.2 Radio detect** (parked, LoRa only)
Send: platformio.ini, main.cpp.
Do: config.h with the pins in 3.1, start the Ra-02 and print the result.
Done when: both nodes print that the radio started.

**1.3 First message** (parked, LoRa only)
Send: config.h, main.cpp.
Do: radio.cpp with send and receive. Node A sends, node B prints text, RSSI and SNR.
Done when: B shows A's messages.

## Phase 2: Protocol
**2.1 Packets** (TEST)
Send: config.h, radio files.
Do: packet.cpp with sender, type, id and text (100 bytes max). Unit tests for encode, decode and bad input.
Done when: tests pass.

**2.2 Ack and retry**
Send: packet and radio files, main.cpp.
Do: ack each message, retry 3 times, then fail. Ignore duplicates. Send a heartbeat for peer online.
Done when: unplugging B makes A report fail.

## Phase 3: Web
**3.1 Serve the app**
Send: platformio.ini, main.cpp, index.html.
Do: access point, LittleFS, copy_web.sh, web server.
Done when: the phone opens DeadAir from the node.

**3.2 Chat over ESP-NOW** (TEST)
Send: web, packet and radio files, js/ws.js, js/mock.js.
Do: WebSocket handling for hello, state, time, msg, ack, retry, fail and peer.
Done when: a message goes phone to phone and shows ACK.

**3.3 History and settings**
Send: web files, js/settings.js, js/state.js.
Do: keep 50 messages, hist_clear, cfg saved to flash, cfg_ok, alert LED.
Done when: settings and history survive a restart.

## Phase 4: GPS and range
**4.1 GPS**
Send: config.h, main.cpp, web files, js/gps.js.
Do: gps.cpp, send local position to the phone, share it with the peer now and then.
Done when: near a window or outside, both positions appear. A first fix can take several minutes.

**4.2 Range test**
Send: web and radio files, js/range.js.
Do: rt_start, rt_stop, rt, rt_done.
Done when: the chart fills on a bench test.

## Phase 5: Finish
**5.1 Encryption**
Send: packet files, web files.
Do: AES-GCM using a key derived from the passphrase. Read safety rule 5 first.
Done when: a wrong passphrase shows nothing.

**5.2 Full run** (TEST)
Send: NOTES.md and any file with a known issue.
Do: power both from power banks, restart each, walk apart (after safety rule 5).
Done when: chat, GPS and range test work with no laptop.

## Phase 6: Offline map
Goal: show how to get to the other node, and which roads to follow. Main roads and streets with names, water, parks, and a few big landmarks (schools, malls, community centres). No other buildings.

**6.1 Download and measure**
Send: nothing.
Do: a script run once on my laptop, with internet, that downloads OpenStreetMap data for the area in section 1 and reports the size. No board changes.
Done when: the real size is printed. (Early estimate for all named streets: 4 to 12 MB, not measured.)

**6.2 Put the map on the boards**
Send: copy_web.sh.
Do: copy maps/map.json.gz (measured 0.38 MB) into firmware/data/. It fits the current file area, so the flash layout stays. Run uploadfs on both boards (erases chat history).
Done when: a phone on each node opens http://192.168.4.1/map.json and gets the map data.

**6.3 Draw the map**
Send: web files.
Do: a real-map look in the app's theme colours, with street names, drag and pinch zoom, and the OpenStreetMap credit. Keep the current plotter where there is no map data.
Done when: the phone shows the map from the node with no internet.

**6.4 Find the other node** (TEST)
Send: web files, js/gps.js.
Do: pins for both nodes, distance and direction, and the age of the peer's last position (it stays on screen when out of range).
Done when: outside, both pins sit on the right streets.

## Phase 7: Extras over ESP-NOW
**7.1 Route highlighting**
Send: tools/map_download.py, js/map.js, js/route.js, js/gps.js.
Do: keep road junctions in the map file, find the shortest way along the roads on the phone, draw it as a pink line with the distance by road. No firmware change. Run map_download.py, then copy_web.sh and uploadfs on both boards (erases chat history).
Limits: avoids motorways, ignores one-way streets, no footpaths or trails, no route if either node is more than 500 m from a mapped road.
Done when: outside, with both nodes a few blocks apart, the line follows streets from one pin to the other.

**7.2 Small photos** (TEST)
Send: index.html, js/photo.js, js/ws.js, js/chat.js, firmware/src/chat.cpp.
Do: a + button that shrinks a picture (32000 base64 characters and 720 px at most, tap to view full screen) and sends it in pieces, one at a time, each ACKed (see 3.3). Both boards need upload and uploadfs (uploadfs erases chat history).
Limits: keep the app open on both phones until it arrives. Photos are not saved, so reloading the app removes them. ACK means the other node got the pieces, not that its phone showed the picture.
Done when: a photo sent from A shows as a picture on B, and one sent from B shows on A.
Troubleshooting: if the other phone shows text starting ~P|, it is running the old web app. Run upload and uploadfs on that board, then reload the page.

**7.3 Cleaner screens**
Send: index.html, styles/app.css, js/.
Do: one-line chat header, photo and quick replies behind +, full screen map with a Details button, range test inside Settings, photos kept when the phone reconnects (not after a page reload). LoRa settings stay, shown only when LoRa is chosen. Web only: copy_web.sh and uploadfs on both boards (erases chat history).
Done when: chat, photo, map, range test and saving settings all work on both phones.

**7.4 Ticks, details and photo progress**
Send: index.html, styles/app.css, js/, firmware/src/chat.*, store.*, main.cpp.
Do: one tick sent, two delivered, two blue seen. Seen is a "~R" message sent when the chat is open on screen; the node saves it. Details switch in Settings for signal and other numbers. Progress ring on photos. Both nodes need upload and uploadfs.
Done when: ticks turn blue only after the other person opens the chat, and stay blue after a reconnect.

## Phase 8: Navigation
**8.1 Better map, spots and search**
Send: tools/, index.html, styles/app.css, js/.
Do: add footpaths, trails, creeks and more places to the map; smoother curves; Walk / Drive switch (driving obeys one-way streets); up to 5 named spots saved on the phone; search for streets and places. No firmware change. Run map_download.py --fresh, then copy_web.sh and uploadfs on both boards (erases chat history).
Limits: no house numbers or sidewalks; no turn restrictions; spots stay on the phone that saved them; no route if an end is more than 500 m from a road or path.
Done when: on a phone, searching a place and tapping a saved spot both draw a route, and Walk and Drive work.

# 5. Progress tracker
- [ ] 0.1
- [ ] 1.1  [ ] 1.2  [ ] 1.3
- [ ] 2.1  [ ] 2.2
- [ ] 3.1  [ ] 3.2  [ ] 3.3
- [ ] 4.1  [ ] 4.2
- [ ] 5.1  [ ] 5.2
- [ ] 6.1  [ ] 6.2  [ ] 6.3  [ ] 6.4
- [ ] 7.1  [ ] 7.2  [ ] 7.3  [ ] 7.4
- [ ] 8.1
