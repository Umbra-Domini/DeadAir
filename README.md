<p align="center"><img src="assets/deadair-logo.svg" alt="DeadAir logo" width="128" height="128"></p>

<h1 align="center">DeadAir</h1>

<p align="center">Chat and find each other with no cell service, using two small radios and two phones.</p>

> [!NOTE]
> **Made by Umbra-Domini. DeadAir is open source under the [MIT License](LICENSE).** It works at short range and is a personal project, not safety equipment.

## What it does

Each radio (I call it a node) is an ESP32-S3 board with a GPS module. It makes its own Wi-Fi network and serves a web app to a phone. The two nodes talk to each other by radio, so there is no SIM card, cell tower or internet involved, and nothing to install on the phone.

With it I can send messages and photos, see where the other node is, and get a route there on a map that is stored on the node.

## Messaging

<p align="center"><img src="docs/messaging.png" alt="Chat with photos, and the list of themes" width="100%"></p>

Messages go from the phone to its node over Wi-Fi, then to the other node by radio. The other node replies to confirm it got the message. If no reply comes, the message is sent again up to 3 times before it is marked as failed.

- One tick means sent, two mean delivered and blue means seen
- Messages can be up to 100 bytes long
- The last 50 messages are saved on each node
- Small photos are split into pieces and sent one at a time

There are five colour themes. One is light, for reading outside in the sun.

## Maps and navigation

<p align="center"><img src="docs/maps.png" alt="Route on the offline map, search results and saved spots" width="100%"></p>

The map covers Surrey and Langley and comes from OpenStreetMap. It is downloaded once with a Python script and copied to the node. The phone draws it and works out the route itself using A* search.

- Shows distance and direction to the other node
- Walk mode can use trails and footpaths
- Drive mode follows one-way streets

The positions in these map screenshots are made up, so they do not show where I am.

### Search

I can search for streets, schools, malls, gas stations and other places without internet. Each result shows what it is and how far away it is. Tapping one shows the route. House numbers are not included.

### Saved spots

I can save up to five places, such as a parked car or a campsite. A spot can be where I am standing, or any point I press and hold on the map. Spots are stored on the phone that saved them.

## Radio and privacy

<p align="center"><img src="docs/radio.png" alt="Encryption settings and the range test" width="100%"></p>

If both nodes have the same passphrase, everything sent between them is encrypted with AES-128-GCM. The nodes store a key made from the passphrase, not the passphrase itself. I can also pick the channel and how strong the radio signal is.

This has not been reviewed by a security expert. It uses a fixed salt and does not protect against recorded messages being sent again.

### Range test

The range test sends 30 messages, one each second, and shows the signal strength and how many were lost. It helps find how far apart the nodes can be.

## Parts

| Quantity | Part | Notes |
|---|---|---|
| 2 | ESP32-S3 N16R8 board | 16 MB flash and 8 MB PSRAM |
| 2 | NEO-6M GPS module with antenna | Needs a view of the sky |
| 2 | Ra-02 (SX1278) LoRa module with antenna | Optional, read the warning below |
| As needed | Jumper wires | 4 for each GPS, 8 for each LoRa module |
| 2 | USB data cables | For power and uploading code |

## Wiring

Both nodes are wired the same way. Unplug USB before moving any wire, and follow the labels printed on your boards.

### GPS to ESP32-S3

| NEO-6M pin | ESP32-S3 pin |
|---|---|
| VCC | 3V3 |
| GND | GND |
| TX | GPIO 18 |
| RX | GPIO 17 |

### LoRa to ESP32-S3 (optional)

| Ra-02 pin | ESP32-S3 pin |
|---|---|
| 3.3V | 3V3 |
| GND | GND |
| SCK | GPIO 12 |
| MISO | GPIO 13 |
| MOSI | GPIO 11 |
| NSS | GPIO 10 |
| RST | GPIO 9 |
| DIO0 | GPIO 14 |

> [!CAUTION]
> I am not using LoRa right now. The 433 MHz Ra-02 does not fit Canada's licence-free radio rules, so check your local rules before you transmit with it. The module runs on 3.3V only, and its antenna must be attached before it gets power.

### ESP32-S3 to ESP32-S3

The two boards need no wires between them. They talk using ESP-NOW, which runs on the 2.4 GHz radio already built into each board.

## Building it

### What you need

- The parts listed above (LoRa is not needed)
- A computer with [PlatformIO](https://platformio.org/), Python 3 and Git
- Internet for the first setup

### 1. Get the code

```
git clone https://github.com/Umbra-Domini/deadair.git
cd deadair
```

### 2. Set a Wi-Fi password

```
cp firmware/src/secrets.example.h firmware/src/secrets.h
```

Open `firmware/src/secrets.h` and replace the example with your own password of at least 8 characters. Git ignores this file, so it stays on your computer.

### 3. Download the map

```
python3 tools/map_download.py
```

To map a different area, change `BOX` in `tools/map_download.py` before running it.

### 4. Upload to both boards

Plug in the first board and run:

```
sh firmware/copy_web.sh
cd firmware
pio run -e nodeA -t uploadfs
pio run -e nodeA -t upload
```

Unplug it, plug in the second board and run:

```
pio run -e nodeB -t uploadfs
pio run -e nodeB -t upload
```

Running `uploadfs` again later clears the saved chat history on that board.

### 5. Connect your phones

| Phone | Join this Wi-Fi | Then open |
|---|---|---|
| First | `DeadAir-A` | `http://192.168.4.1` |
| Second | `DeadAir-B` | `http://192.168.4.1` |

Use the password from step 2. The Wi-Fi has no internet, so if your phone asks, choose to stay connected.

## Built with

| Part | Tools |
|---|---|
| Node code | C++ with the Arduino framework |
| Web app | Plain HTML, CSS and JavaScript |
| Web server | [ESPAsyncWebServer](https://github.com/ESP32Async/ESPAsyncWebServer) |
| Messages | [ArduinoJson](https://arduinojson.org/) |
| GPS | [TinyGPSPlus](https://github.com/mikalhart/TinyGPSPlus) |
| Radio | ESP-NOW, with [RadioLib](https://github.com/jgromes/RadioLib) for LoRa |

## Credits and license

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the Open Database License
- Code released under the [MIT License](LICENSE)

Found a problem? [Open an issue](https://github.com/Umbra-Domini/deadair/issues).
