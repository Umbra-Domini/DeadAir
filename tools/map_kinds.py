"""Which OpenStreetMap places go on the map, and which way roads can be driven."""

# amenity or shop tag: name shown in the app
KINDS = {
    "school": "school", "college": "college", "university": "university",
    "hospital": "hospital", "community_centre": "community centre",
    "library": "library", "mall": "mall", "fuel": "gas station",
    "restaurant": "restaurant food", "fast_food": "fast food", "cafe": "cafe coffee",
    "supermarket": "grocery", "convenience": "convenience store",
    "pharmacy": "pharmacy", "police": "police", "fire_station": "fire hall",
    "bus_station": "bus exchange", "toilets": "washroom",
}
# the landmarks drawn from further out; the rest only show when zoomed in
BIG = {"school", "college", "university", "hospital", "community_centre",
       "library", "mall"}
# worth keeping even when OpenStreetMap has no name for it
NAMELESS = {"fuel", "police", "fire_station", "bus_station", "toilets"}


def road_flags(tags, pts):
    """1 = motorway (no walking), 2 = one way. Returns points in travel order."""
    motorway = tags.get("highway", "").startswith("motorway")
    oneway = tags.get("oneway")
    if oneway == "-1":
        pts = pts[::-1]
    one = oneway in ("yes", "1", "true", "-1") or (
        oneway != "no" and (motorway or tags.get("junction") == "roundabout"))
    bits = (1 if motorway else 0) + (2 if one else 0)
    return pts, [bits] if bits else []
