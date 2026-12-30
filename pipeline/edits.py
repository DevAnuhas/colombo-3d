"""Streets that differ from OSM: ends that it joins in the wrong place, flyovers that it does not have yet, and streets that it
draws under a ramp although they run beside it."""

import csv
import math

import numpy as np
import shapely
from shapely.geometry import LineString, Point
from shapely.ops import linemerge, substring

from common import OVERRIDES, road_width

THROUGH = {"trunk", "primary", "secondary", "tertiary"}  # cross under a flyover; smaller streets end at the street beside it
FORK = 24.0  # metres in which the streets beside a flyover swing out, before its ramp begins


def rows(name):
    with open(OVERRIDES / f"{name}.csv", newline="") as f:
        return list(csv.DictReader(f))


def spot(text):
    return tuple(float(v) for v in text.split())


def with_node(line, p, slack=0.5):
    """The line with a vertex at `p`, or as it is when it has one within `slack` metres. Gives the vertex as well."""
    pts = list(line.coords)
    near = min(pts, key=lambda q: math.dist(p, q))
    if math.dist(near, p) < slack:
        return line, near
    d, p = line.project(Point(p)), line.interpolate(line.project(Point(p))).coords[0]
    k = next(i for i in range(1, len(pts)) if LineString(pts[:i + 1]).length >= d)
    return LineString([*pts[:k], p, *pts[k:]]), p


def join(roads):
    """overrides/joins.csv: the end of `way` at `was` belongs at `now`, on the street `onto`."""
    by_id = {r["id"]: r for r in roads}
    for row in rows("joins"):
        way, onto = by_id[row["way"]], by_id[row["onto"]]
        onto["geom"], p = with_node(onto["geom"], spot(row["now"]))
        pts = list(way["geom"].coords)
        k = min((0, -1), key=lambda i: math.dist(pts[i], spot(row["was"])))
        assert math.dist(pts[k], spot(row["was"])) < 1, f"{row['way']} does not end at {row['was']}"
        pts[k] = p
        way["geom"] = LineString(pts)


def clear_ramps(layers):
    """Streets run beside a flyover, not under its ramps: wherever overrides/flyovers.csv says `clear`, the ones along it move
    out until both fit, and everything that meets them there moves along."""
    roads = layers["roads"]
    decks = {row["way"] for row in rows("flyovers") if row["clear"]}
    raised = {row["way"] for row in rows("flyovers")}
    for row in rows("flyovers"):  # where the streets part right at the foot, the ramp begins `lead` metres later
        if row["lead"]:
            r = next(r for r in roads if r["id"] == row["way"])
            line, lead = r["geom"], float(row["lead"])
            others = {p for o in roads if o["id"] in raised and o is not r for p in (o["geom"].coords[0], o["geom"].coords[-1])}
            foot, rest = (0, lead), (lead, line.length)
            if line.coords[0] in others:
                foot, rest = (line.length - lead, line.length), (0, line.length - lead)
            r["geom"] = substring(line, *rest)
            roads.append({**r, "id": f"{r['id']}-foot", "geom": substring(line, *foot), "tags": {k: v for k, v in r["tags"].items() if k not in ("bridge", "layer")}})
    joined = linemerge([r["geom"] for r in roads if r["id"] in decks])
    feet = {p for l in shapely.get_parts(joined) for p in (l.coords[0], l.coords[-1])}
    onto = {r["id"] for r in roads if feet & {r["geom"].coords[0], r["geom"].coords[-1]}}  # lead straight to a ramp
    for line in shapely.get_parts(joined):  # from foot to foot
        moved = {}
        half = max(road_width(r["tags"]) for r in roads if r["id"] in decks and line.distance(r["geom"].interpolate(0.5, normalized=True)) < 0.1) / 2
        c = np.array(line.coords)
        line = LineString([c[0] + (c[0] - c[1]) / math.dist(c[0], c[1]) * FORK, *c, c[-1] + (c[-1] - c[-2]) / math.dist(c[-1], c[-2]) * FORK])
        around = shapely.box(*line.buffer(25).bounds)
        for r in roads:
            width = road_width(r["tags"])
            if r["id"] in raised | onto or not width or r["tags"].get("oneway") != "yes" or r["tags"]["highway"].endswith("_link") or not r["geom"].intersects(around):
                continue
            pts = [np.array(r["geom"].coords[0])]
            for p in np.array(r["geom"].coords)[1:]:  # near enough together to follow the ramp
                n = math.ceil(math.dist(p, pts[-1]) / 12) if line.distance(LineString([pts[-1], p])) < 25 else 1
                pts += [pts[-1] + (p - pts[-1]) * k / n for k in range(1, n)] + [p]
            found = []
            for k, p in enumerate(pts):
                s = line.project(Point(p))
                a, b = (np.array(line.interpolate(max(0, min(line.length, s + d))).coords[0]) for d in (-1, 1))
                t, u = (b - a) / math.dist(a, b), pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]
                if 0 < s < line.length and abs(t @ u) > 0.9 * math.hypot(*u):
                    foot, out = np.array(line.interpolate(s).coords[0]), np.array([-t[1], t[0]])
                    found.append((k, foot, out, float((p - foot) @ out), min(s, line.length - s)))
            if not found:
                continue
            side = 1 if sum(d for *_, d, _ in found if abs(d) < 25) > 0 else -1
            for k, foot, out, d, s in found:
                need = (half + width / 2 + 0.9) * min(1, s / FORK)
                if abs(d) < need:
                    moved[tuple(pts[k])] = tuple(foot + out * side * need)
            r["geom"] = LineString(pts)
        at = lambda p: moved.get(tuple(p), tuple(p))
        for r in roads:
            r["geom"] = LineString([at(p) for p in r["geom"].coords])
        for r in layers["restrictions"]:
            r["via"] = [at(p) for p in r["via"]]
        for n in layers["road_nodes"]:
            n["geom"] = Point(at(n["geom"].coords[0]))


def raise_streets(roads):
    """overrides/bypasses.csv: the street along `ways` between two of its vertices goes up on a deck, and a one-way street on
    either side takes its place on the ground. Gives the lengths of the ramps and the widths of the new ways, the
    way 02_streets.py has them from flyovers.csv and roads.csv."""
    ramps, widths = {}, {}
    for row in rows("bypasses"):
        ids, ends = row["ways"].split(), [spot(row["from"]), spot(row["to"])]
        mine = [r for r in roads if r["id"] in ids]
        street = linemerge([r["geom"] for r in mine])
        at = [street.project(Point(p)) for p in ends]
        if at[0] > at[1]:
            street = street.reverse()
            at = [street.project(Point(p)) for p in ends]
        for p, d in zip(ends, at):
            assert min(math.dist(p, q) for q in street.coords) < 1 and street.distance(Point(p)) < 1, f"{row['name']}: no vertex at {p}"
        stretch = substring(street, *at)
        # The deck ends on the very vertices of the street, and shares none with what passes below.
        exact = [min(street.coords, key=lambda q: math.dist(p, q)) for p in ends]
        deck = LineString([exact[0], *((x + 0.3, z + 0.3) for x, z in stretch.simplify(2.5).coords[1:-1]), exact[1]])
        for r in mine:  # what is left of them on the ground
            pts = [p for p in r["geom"].coords if p in exact or not at[0] < street.project(Point(p)) < at[1]]
            r["geom"] = LineString(pts) if len(pts) > 1 else None
        aside, first = float(row["deck"]) / 2 + 1.2 + float(row["side"]) / 2, deck.coords[0]
        sides = []
        for sign in (1, -1):  # people drive on the left
            middle = substring(deck.offset_curve(sign * aside), FORK, deck.length - FORK)
            pts = [first, *middle.coords, deck.coords[-1]]
            sides.append(LineString(pts if math.dist(pts[1], first) < math.dist(pts[-2], first) else [first, *middle.coords[::-1], deck.coords[-1]]))
        left = lambda l: shapely.LinearRing([*deck.coords, *l.coords[::-1]]).is_ccw  # z grows to the south, so this is mirrored
        sides.sort(key=left)
        for r in roads:
            if not r["geom"] or r in mine or not r["geom"].intersects(LineString(stretch.coords).buffer(0.1)) or r["tags"].get("tunnel") == "yes":
                continue
            for k, side in enumerate(sides):
                cross = [g for g in shapely.get_parts(r["geom"].intersection(side)) if g.geom_type == "Point"]
                for g in cross:
                    sides[k], p = with_node(sides[k], g.coords[0])
                    r["geom"], q = with_node(r["geom"], p, 0.05)
                    pts = [p if s == q else s for s in r["geom"].coords]
                    if r["tags"]["highway"].removesuffix("_link") not in THROUGH:
                        i = pts.index(p)
                        pts = max(pts[:i + 1], pts[i:], key=lambda l: LineString(l).distance(stretch) if len(l) > 1 else -1)
                    r["geom"] = LineString(pts)
        tags = {**mine[0]["tags"], "name": row["street"] or mine[0]["tags"].get("name", "")}
        two = {**tags, "lanes": "2", "oneway": "no"}
        new = [("deck", substring(deck, FORK, deck.length - FORK), {**two, "name": row["name"], "bridge": "yes", "layer": "1"})]
        new += [("foot", substring(deck, 0, FORK), two), ("end", substring(deck, deck.length - FORK, deck.length), two)]
        new += [(n, l, {**tags, "lanes": "1", "oneway": "yes"}) for n, l in (("left", sides[0]), ("right", sides[1].reverse()))]
        for name, geom, t in new:
            roads.append({**mine[0], "id": f"{ids[0]}-{name}", "geom": geom, "tags": t})
            half = float(row["side" if name in ("left", "right") else "deck"]) / 2
            widths[f"{ids[0]}-{name}"] = [{"left": half, "right": half, "lanes": "", "until": ""}]
        ramps[f"{ids[0]}-deck"] = float(row["ramp"])
        print(f"streets: {row['name']} added, {deck.length:.0f} m")
        kept = {p for r in mine if r["geom"] for p in r["geom"].coords}
        assert {deck.coords[0], deck.coords[-1]} <= kept and not kept & set(deck.coords[1:-1]), f"{row['name']} is not joined to the street at both ends only"
    roads[:] = [r for r in roads if r["geom"]]
    return ramps, widths
