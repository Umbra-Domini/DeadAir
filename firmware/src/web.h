#pragma once
#include <ArduinoJson.h>

// Starts the WiFi access point, serves the web app and opens the /ws socket.
bool webBegin();
void webPoll();                           // hands phone messages to chat.cpp
void webSend(const JsonDocument &doc);    // sends to every connected phone
