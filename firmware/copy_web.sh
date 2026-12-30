#!/bin/sh
# Copies the web app into firmware/data/ so it can be uploaded to the node.
set -e
cd "$(dirname "$0")"
rm -rf data
mkdir data
cp -r ../index.html ../manifest.webmanifest ../assets ../js ../styles data/
echo "Web app copied: $(du -sh data | cut -f1)"
# The map from tools/map_download.py. The node serves it as /map.json.
if [ -f ../maps/map.json.gz ]; then
  cp ../maps/map.json.gz data/
  echo "Map copied: $(du -h data/map.json.gz | cut -f1)"
else
  echo "No map yet. Run: python3 tools/map_download.py"
fi
