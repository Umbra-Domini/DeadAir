# DeadAir

Off-grid chat and navigation on two ESP32-S3 boards. No SIM card, cell towers or internet.

Each node makes its own Wi-Fi network and serves a web app to a phone. The two nodes talk to each other by radio using ESP-NOW.

![DeadAir map screen with simulated GPS positions](docs/map.png)

*Map screen with simulated positions.*

## Features

- Text chat with delivery and seen ticks, retries and saved history
- Small photos, sent in pieces
- Optional AES encryption using a shared passphrase
- GPS position of both nodes on an offline street map
- Walking and driving routes, worked out on the phone
- Search for streets and places, and up to five saved spots
- Signal range test and colour themes

## How it works

```
Phone  <-- Wi-Fi + WebSocket -->  Node A  <-- ESP-NOW -->  Node B  <-- Wi-Fi + WebSocket -->  Phone
```

| Part | Used |
|---|---|
| Boards | 2 x ESP32-S3 N16R8 |
| GPS | NEO-6M, 9600 baud (GPS TX to GPIO 18, RX to GPIO 17, 3V3 and GND) |
| Firmware | C++, Arduino framework, PlatformIO |
| Web app | Plain HTML, CSS and JavaScript, stored on the board (LittleFS) |
| Map | OpenStreetMap data, packed by a Python script |
| Routing | A* search in the browser |

## Build it

1. Install [PlatformIO](https://platformio.org/).
2. Copy `firmware/src/secrets.example.h` to `firmware/src/secrets.h` and set a Wi-Fi password.
3. Download the map (needs internet). The area is set by `BOX` in `tools/map_download.py`.
   ```
   python3 tools/map_download.py
   ```
4. Upload the web app and firmware to the first board:
   ```
   sh firmware/copy_web.sh
   cd firmware
   pio run -e nodeA -t uploadfs
   pio run -e nodeA -t upload
   ```
5. Repeat the two `pio` commands with `nodeB` for the second board.
6. Join the `DeadAir-A` or `DeadAir-B` Wi-Fi on your phone and open `http://192.168.4.1`.

## Limits

- Range is that of 2.4 GHz ESP-NOW, so this is for nearby use, not across a city.
- Encryption is a learning project and has not been security reviewed. It has a fixed key-derivation salt and no replay protection.
- Routes ignore turn restrictions, and search does not know house numbers.
- LoRa code is in the repository but parked. Do not transmit at 433 MHz without checking your local radio rules.

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License.

Built with help from Claude, an AI assistant.
