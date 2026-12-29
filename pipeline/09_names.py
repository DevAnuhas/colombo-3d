"""What things are called, for the big map, its search and the line that says where one is: web/src/names.json.

Places are [name, kind, tier, x, z]. The lower the tier, the further out the map shows them: 0 areas, 1 landmarks,
2 what people give directions by, 3 institutions and named buildings, 4 shops, food and banks.
Streets are [name, rank, line, line...], a line being a flat list of whole metres. Needs only data/core.geojsonseq.
"""

import csv
import json
import re
from collections import Counter, defaultdict

import shapely
from shapely.geometry import shape

from common import DATA, EXTENT, OVERRIDES, ROOT, to_local

RANK = {"trunk": 2, "primary": 2, "secondary": 1, "tertiary": 1, "residential": 0, "unclassified": 0, "living_street": 0, "pedestrian": 0}
# The first tag that matches decides: key, values or None for any, what the search calls it, tier.
KINDS = [
    ("railway", {"station", "halt"}, "Railway station", 2),
    ("amenity", {"bus_station"}, "Bus station", 2),
    ("tourism", {"museum", "gallery"}, "Museum", 2),
    ("tourism", {"attraction"}, "Sight", 2),
    ("historic", {"monument", "memorial", "castle"}, "Monument", 3),
    ("amenity", {"hospital"}, "Hospital", 3),
    ("amenity", {"clinic"}, "Clinic", 4),
    ("healthcare", None, "Clinic", 4),
    ("amenity", {"university"}, "University", 3),
    ("amenity", {"school", "college", "kindergarten"}, "School", 3),
    ("office", {"educational_institution"}, "School", 4),
    ("amenity", {"place_of_worship"}, "Place of worship", 3),
    ("amenity", {"theatre", "arts_centre"}, "Theatre", 3),
    ("amenity", {"cinema"}, "Cinema", 3),
    ("amenity", {"library"}, "Library", 3),
    ("amenity", {"townhall", "courthouse"}, "Public building", 2),
    ("amenity", {"police"}, "Police", 3),
    ("amenity", {"fire_station"}, "Fire station", 3),
    ("amenity", {"post_office"}, "Post office", 3),
    ("amenity", {"marketplace"}, "Market", 3),
    ("amenity", {"community_centre", "conference_centre", "events_venue"}, "Hall", 3),
    ("shop", {"mall", "department_store"}, "Shopping centre", 3),
    ("tourism", {"hotel"}, "Hotel", 3),
    ("tourism", {"hostel", "guest_house", "apartment", "motel"}, "Guest house", 4),
    ("leisure", {"park", "garden"}, "Park", 3),
    ("leisure", {"stadium", "sports_centre", "pitch"}, "Sports", 3),
    ("office", {"diplomatic"}, "Embassy", 3),
    ("office", {"government"}, "Government", 3),
    ("amenity", {"restaurant", "fast_food", "food_court"}, "Restaurant", 4),
    ("amenity", {"cafe", "ice_cream"}, "Café", 4),
    ("amenity", {"bar", "pub", "nightclub", "casino"}, "Bar", 4),
    ("amenity", {"bank"}, "Bank", 4),
    ("amenity", {"fuel"}, "Fuel", 4),
    ("amenity", {"pharmacy"}, "Pharmacy", 4),
    ("shop", {"supermarket", "convenience"}, "Supermarket", 4),
    ("shop", None, "Shop", 4),
    ("office", None, "Office", 4),
    ("building", {"apartments", "residential"}, "Apartments", 4),
    ("building", {"yes", "commercial", "office", "public", "civic", "government", "retail", "hotel", "industrial"}, "Building", 4),
]
LARGE = 9000  # square metres from which a park, a hospital and the like is something people steer by
LOCAL = {"Embassy", "Government", "School", "Sports"}  # known well enough, but there are too many to show from far away
ROUND = re.compile(r" (Roundabout|Round About|RB|Circus)$")  # a name for a spot, though the map has it on roads
APART = {1: 700, 2: 700, 3: 220, 4: 80}  # metres between two things of one name, by tier: nearer they are the same


def plain(name):
    return re.sub(r"[^a-z0-9]", "", name.lower())


def kind_of(tags):
    if any(k.startswith(("disused:", "abandoned:", "demolished:")) for k in tags):
        return None
    return next(((kind, tier) for key, values, kind, tier in KINDS if key in tags and (values is None or tags[key] in values)), None)


with open(OVERRIDES / "names.csv", newline="", encoding="utf8") as f:
    rows = list(csv.DictReader(f))
fixes = {r["name"]: r for r in rows if not r["x"]}
unused = set(fixes)
found, ways, rounds = [], defaultdict(list), defaultdict(list)
with open(DATA / "core.geojsonseq", encoding="utf8") as f:
    for line in f:
        feature = json.loads(line)
        tags = feature["properties"]
        name = (tags.get("name:en") or tags.get("name") or "").split(";")[0].strip()
        if not name or name.isdigit():
            continue
        geom = to_local(shape(feature["geometry"]))
        if tags.get("highway") in RANK:
            if ROUND.search(name):
                rounds[ROUND.sub(lambda m: " Circus" if m[1] == "Circus" else " Roundabout", name)].append(geom)
            elif geom.geom_type == "LineString" and not name.endswith((" Connection", " Siding")):
                ways[name].append((RANK[tags["highway"]], geom))
            continue
        kind = kind_of(tags)
        if not kind or not geom.intersects(EXTENT) or not name.isprintable() or not re.search("[A-Za-z]{2}", name) or re.fullmatch(r"Grade \d+", name):
            continue
        what, tier = kind
        at = geom.centroid if geom.contains(geom.centroid) else geom.representative_point()
        if tier == 3 and what not in LOCAL and ("wikidata" in tags or "wikipedia" in tags or geom.area > LARGE):
            tier = 2
        if name in fixes:
            unused.discard(name)
            fix = fixes[name]
            if not fix["show"]:
                continue
            name, what, tier = fix["show"], fix["kind"] or what, int(fix["tier"] or tier)
        elif what == "Railway station" and not name.endswith(("Station", "Halt")):
            name += " Railway Station"
        elif what == "Police" and "olice" not in name:
            name += " Police Station"
        if name.islower():
            name = " ".join(w[0].upper() + w[1:] for w in name.split())
        if EXTENT.contains(at):
            found.append((tier, -geom.area, name, what, at))
for name, parts in rounds.items():
    at = shapely.union_all(parts).centroid
    if name in fixes:
        unused.discard(name)
        name = fixes[name]["show"]
    if name and EXTENT.contains(at):
        found.append((3, 0, name, "Roundabout", at))

if unused:
    raise SystemExit(f"names.csv: nothing on the map is called {sorted(unused)}")

# The same thing is often there twice, as a point and as its building.
found.sort(key=lambda p: p[:3])
places, by_name = [[r["show"], r["kind"], int(r["tier"]), int(r["x"]), int(r["z"])] for r in rows if r["x"]], defaultdict(list)
for tier, _, name, what, at in found:
    if any(at.distance(other) < APART[tier] for other in by_name[plain(name)]):
        continue
    by_name[plain(name)].append(at)
    places.append([name, what, tier, round(at.x), round(at.y)])

streets = []
for name, parts in sorted(ways.items()):
    merged = shapely.line_merge(shapely.union_all([g for _, g in parts]).intersection(EXTENT)).simplify(1.5)
    lines = sorted((g for g in shapely.get_parts(merged) if g.geom_type == "LineString" and g.length > 25), key=lambda g: -g.length)
    if lines:
        streets.append([name, max(r for r, _ in parts), *([round(v) for p in g.coords for v in p] for g in lines)])

out = ROOT / "web" / "src" / "names.json"
line = lambda rows: ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows)
out.write_text(f'{{"places":[\n{line(places)}\n],"streets":[\n{line(streets)}\n]}}\n', encoding="utf8", newline="\n")
print(f"names: {len(places)} places {dict(sorted(Counter(p[2] for p in places).items()))}, {len(streets)} streets, {out.stat().st_size / 1e3:.0f} kB")
