#!/usr/bin/env python3
"""Step 6.1: download OpenStreetMap data for Surrey and Langley and report its size.

Run from the deadair folder:  python3 tools/map_download.py
Add --fresh to download again. Map data (c) OpenStreetMap contributors (ODbL).
"""
import gzip
import json
import math
import os
import sys
import urllib.parse
import urllib.request

from map_kinds import BIG, KINDS, NAMELESS, road_flags

# south, west, north, east: a box around Surrey, both Langleys (and White Rock)
BOX = (49.000, -122.920, 49.225, -122.405)
URL = "https://overpass-api.de/api/interpreter"
RAW, OUT = "maps/raw.json", "maps/map.json"
MAJOR = "motorway|trunk|primary|secondary|tertiary"
ROADS = MAJOR + "|" + "|".join(k + "_link" for k in MAJOR.split("|"))
ROADS += "|unclassified|residential|living_street"
PATHS = "footway|path|cycleway|pedestrian|track|steps|bridleway"

QUERY = f"""[out:json][timeout:600][maxsize:268435456][bbox:{",".join(map(str, BOX))}];
(way[highway~"^({ROADS})$"];
 way[highway~"^({PATHS})$"][footway!=sidewalk][access!~"^(private|no)$"];
 way[natural~"^(water|coastline)$"]; way[waterway~"^(river|stream)$"]; way[leisure=park];
 relation[natural=water]; relation[leisure=park];);
out geom;
(nwr[amenity~"^(school|college|university|hospital|community_centre|library)$"][name];
 nwr[shop=mall][name];
 nwr[amenity~"^(fuel|restaurant|fast_food|cafe|pharmacy|police|fire_station|bus_station|toilets)$"];
 nwr[shop~"^(supermarket|convenience)$"];);
out tags center;"""


def download():
    print("Downloading from OpenStreetMap, this can take a few minutes...")
    body = urllib.parse.urlencode({"data": QUERY}).encode()
    req = urllib.request.Request(URL, body, {"User-Agent": "DeadAir-map/0.1"})
    with urllib.request.urlopen(req, timeout=900) as res:
        data = res.read()
    reply = json.loads(data)
    if "remark" in reply:  # the server reports a cut-off download here
        sys.exit("Server problem: " + reply["remark"])
    with open(RAW, "wb") as f:
        f.write(data)


def simplify(pts, joins=(), tol=3.0):
    """Drop points closer than tol metres to the line (Douglas-Peucker)."""
    if len(pts) < 3:
        return pts
    xy = [(p[1] * 72900, p[0] * 111200) for p in pts]  # metres near 49 N
    keep = {0, len(pts) - 1} | {i for i, p in enumerate(pts) if p in joins}
    ends = sorted(keep)
    todo = list(zip(ends, ends[1:]))
    while todo:
        a, b = todo.pop()
        (ax, ay), (bx, by) = xy[a], xy[b]
        dx, dy = bx - ax, by - ay
        length = dx * dx + dy * dy
        far, where = tol, None
        for i in range(a + 1, b):
            px, py = xy[i][0] - ax, xy[i][1] - ay
            t = max(0, min(1, (px * dx + py * dy) / length)) if length else 0
            d = math.hypot(px - t * dx, py - t * dy)
            if d > far:
                far, where = d, i
        if where is not None:
            keep.add(where)
            todo += [(a, where), (where, b)]
    return [pts[i] for i in sorted(keep)]


def pack(pts):
    """[lat, lon] pairs to small integers: each point is the step from the last."""
    out, last = [], (round(BOX[0] * 1e5), round(BOX[1] * 1e5))
    for lat, lon in pts:
        now = (round(lat * 1e5), round(lon * 1e5))
        out += [now[0] - last[0], now[1] - last[1]]
        last = now
    return out


def kind(tags):
    if "highway" in tags:
        if tags["highway"] in PATHS.split("|"):
            return "path"
        return "major" if tags["highway"].split("_")[0] in MAJOR.split("|") else "street"
    if tags.get("leisure") == "park":
        return "park"
    if tags.get("natural") == "coastline":
        return "coast"
    way = tags.get("waterway")
    return way if way in ("river", "stream") else "water"


def convert(elements):
    m = {"credit": "(c) OpenStreetMap contributors", "box": BOX, "names": [],
         "major": [], "street": [], "path": [], "water": [], "river": [],
         "stream": [], "coast": [],
         "park": [], "places": []}
    seen = {}
    count = {}  # a point used by two roads is a junction and must be kept
    for e in elements:
        if "highway" in e.get("tags", {}):
            for p in e.get("geometry", []):
                q = (p["lat"], p["lon"])
                count[q] = count.get(q, 0) + 1
    joins = {q for q, n in count.items() if n > 1}
    for e in elements:
        tags = e.get("tags", {})
        name = tags.get("name", "")
        if "amenity" in tags or "shop" in tags:
            what = tags.get("amenity") if tags.get("amenity") in KINDS else tags.get("shop")
            c = e.get("center", e)
            if what in KINDS and "lat" in c and (name or what in NAMELESS):
                m["places"].append([name, *pack([(c["lat"], c["lon"])]),
                                    KINDS[what], int(what in BIG)])
            continue
        if name not in seen:
            seen[name] = len(m["names"])
            m["names"].append(name)
        # a relation is a large shape in several pieces
        parts = [x for x in e.get("members", []) if x.get("role") != "inner"]
        for part in parts or [e]:
            pts = [(p["lat"], p["lon"]) for p in part.get("geometry", []) if p]
            if len(pts) > 1:
                pts, flags = road_flags(tags, pts) if "highway" in tags else (pts, [])
                m[kind(tags)].append([seen[name], pack(simplify(pts, joins)), *flags])
    return m


def main():
    os.makedirs("maps", exist_ok=True)
    if "--fresh" in sys.argv or not os.path.exists(RAW):
        download()
    with open(RAW, "rb") as f:
        m = convert(json.load(f)["elements"])
    data = json.dumps(m, separators=(",", ":")).encode()
    small = gzip.compress(data, 9)
    with open(OUT, "wb") as f:
        f.write(data)
    with open(OUT + ".gz", "wb") as f:
        f.write(small)
    for key in ("major", "street", "path", "water", "river", "stream",
                "coast", "park", "places"):
        print(f"{key:8} {len(m[key]):6}")
    print(f"Map size: {len(data) / 1e6:.2f} MB, compressed {len(small) / 1e6:.2f} MB")
    if len(small) > 2.9e6:
        print("TOO BIG for the boards. Do not upload; tell the AI this size.")


if __name__ == "__main__":
    main()
