"""Shared constants, projection and file helpers for the pipeline steps."""

import csv
import pickle
import re
import zlib
from pathlib import Path

import numpy as np
import shapely
from pyproj import Transformer

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
WORK = DATA / "work"
OVERRIDES = Path(__file__).resolve().parent / "overrides"

LAT0, LNG0 = 6.9270, 79.8450
TILE = 250.0
# Tiles from west to east and from north to south. Port City to Dehiwala, and Rajagiriya and Nugegoda.
# The first map, Fort to Kollupitiya, started at -780, -1665. Move the corner by whole tiles only, or every tile is cut differently.
# To grow the map change these numbers, the same ones in 08_tile.mjs, and the two boxes in fetch.sh with them.
GRID_X0, GRID_Z0, GRID_NX, GRID_NZ = -2780.0, -1665.0, 36, 42
EXTENT = shapely.box(GRID_X0, GRID_Z0, GRID_X0 + GRID_NX * TILE, GRID_Z0 + GRID_NZ * TILE)

FLOOR_M = 3.2
RISE_UNITS = 200  # steps per metre in the raster of bridge heights

_to_local = Transformer.from_crs(
    4326, f"+proj=aeqd +lat_0={LAT0} +lon_0={LNG0} +units=m", always_xy=True
)


def to_local(geom):
    """WGS84 geometry to local metres: x = east, second coordinate = south (three.js z)."""

    def fn(c):
        x, y = _to_local.transform(c[:, 0], c[:, 1])
        return np.column_stack([x, -np.asarray(y)])

    return shapely.transform(shapely.force_2d(geom), fn)


def squares(size):
    """The whole map cut into squares, for work that is much quicker piece by piece."""
    x0, z0, x1, z1 = EXTENT.buffer(20).bounds
    gx, gz = (g.ravel() for g in np.meshgrid(*(np.arange(np.floor(a / size) * size, b, size) for a, b in ((x0, x1), (z0, z1)))))
    return shapely.box(gx, gz, gx + size, gz + size)


def halve(geom, x0, z0, size, nx, nz, grid_size=None):
    """What lies in every square of a grid, by column and row. The area is halved again and again: cutting something as large as
    all streets into thousands of squares one by one takes an hour."""
    out, todo = {}, [(geom, 0, 0, nx, nz)]
    while todo:
        g, i0, j0, i1, j1 = todo.pop()
        g = shapely.intersection(g, shapely.box(x0 + i0 * size, z0 + j0 * size, x0 + i1 * size, z0 + j1 * size), grid_size=grid_size)
        if g.is_empty:
            continue
        if g.geom_type == "GeometryCollection":  # a cut can leave points and lines where a surface only touches it
            parts = shapely.get_parts(shapely.get_parts(g))
            of = shapely.get_dimensions(parts)
            g = (shapely.multipoints, shapely.multilinestrings, shapely.multipolygons)[of.max()](parts[of == of.max()])
        if i1 - i0 == j1 - j0 == 1:
            out[i0, j0] = g
        elif i1 - i0 >= j1 - j0:
            m = (i0 + i1) // 2
            todo += [(g, i0, j0, m, j1), (g, m, j0, i1, j1)]
        else:
            m = (j0 + j1) // 2
            todo += [(g, i0, j0, i1, m), (g, i0, m, i1, j1)]
    return out


def cut_up(geom, size):
    """The pieces of something in the same squares as `squares`, without the empty ones."""
    x0, z0, x1, z1 = EXTENT.buffer(20).bounds
    i, j = np.floor(x0 / size), np.floor(z0 / size)
    return halve(geom, i * size, j * size, size, int(np.ceil(x1 / size) - i), int(np.ceil(z1 / size) - j))


class Taken:
    """Ground that something stands on, with a margin around it. Growing the shapes piece by piece and never joining them is
    what makes this quick: one shape of all the streets of the city takes minutes."""

    def __init__(self, *shapes):
        """Pairs of a geometry and its margin in metres."""
        self.pieces = np.concatenate([shapely.buffer(self.pieces_of(geom), margin) if margin else self.pieces_of(geom) for geom, margin in shapes])
        self.tree = shapely.STRtree(self.pieces)

    @staticmethod
    def pieces_of(geom):
        return np.array([p for g in cut_up(geom, 100).values() for p in shapely.get_parts(shapely.get_parts(g))], dtype=object)

    def holds(self, x, z):
        """Whether a point is taken, or which of several are."""
        points = np.atleast_1d(shapely.points(x, z))
        out = np.zeros(len(points), bool)
        out[self.tree.query(points, predicate="intersects")[0]] = True
        return out if np.ndim(x) else bool(out[0])


def polygons(geom):
    """Flatten any geometry to its valid, non-empty polygons."""
    if geom is None or geom.is_empty:
        return []
    if not geom.is_valid:
        geom = shapely.make_valid(geom)
    return [p for p in shapely.get_parts(shapely.get_parts(geom)) if p.geom_type == "Polygon" and p.area > 0]


def num(value):
    """First number in a tag value ("15 m" -> 15.0), else None."""
    m = re.match(r"\s*(-?\d+(?:\.\d+)?)", str(value)) if value is not None else None
    return float(m.group(1)) if m else None


def unit(key, salt=""):
    """Stable pseudo-random number in [0, 1) for an id."""
    return zlib.crc32(f"{key}{salt}".encode()) / 2**32


def height_at(rise, x, z):
    """Metres that bridge decks lift the ground here: the raster from 05_roads_water.py, read the way the app does."""
    rows, columns = rise.shape
    step = GRID_NX * TILE / (columns - 1)
    u, v = (np.clip((np.asarray(a) - o) / step, 0, n - 1.001) for a, o, n in ((x, GRID_X0, columns), (z, GRID_Z0, rows)))
    i, j = u.astype(int), v.astype(int)
    f, g = u - i, v - j
    return ((rise[j, i] * (1 - f) + rise[j, i + 1] * f) * (1 - g) + (rise[j + 1, i] * (1 - f) + rise[j + 1, i + 1] * f) * g) / RISE_UNITS


def load_overrides():
    with open(OVERRIDES / "heights.csv", newline="") as f:
        return {r["osm_id"]: r for r in csv.DictReader(f)}


def save(name, obj):
    WORK.mkdir(parents=True, exist_ok=True)
    (WORK / f"{name}.pkl").write_bytes(pickle.dumps(obj))


def load(name):
    return pickle.loads((WORK / f"{name}.pkl").read_bytes())


# Carriageway width by highway class in metres; `lanes` wins when tagged.
ROAD_WIDTH = {
    "trunk": 10, "primary": 9, "secondary": 8, "tertiary": 7, "residential": 5.5, "unclassified": 5.5,
    "living_street": 5, "busway": 4, "service": 3.5,
}
PATH_WIDTH = {"pedestrian": 5, "footway": 2.2, "path": 1.8, "cycleway": 2.2, "steps": 2.2, "raceway": 7}

# Port City and its breakwater: land made out of the sea, where nothing grows that nobody planted.
PORT_CITY = shapely.union_all([shapely.box(GRID_X0, GRID_Z0, -450, 800), shapely.box(-450, -310, -385, 800)])
# The lawn of the festivals and the way in from the street. The stage on it is in web/src/world/venues.ts.
BEACH_PARK, BEACH_PARK_WALK = shapely.box(-1508, -138, -1432, -13), shapely.box(-1473.5, -13, -1466.5, 60)


def road_width(tags):
    """Width of a drivable way, or None for paths and classes we do not draw.

    Motorways here are only the Port Access Elevated Highway: a viaduct with no at-grade ramps, so
    flattening it would cut a road through the port, and nothing could reach it in the air.
    """
    cls = tags["highway"].removesuffix("_link")
    if cls not in ROAD_WIDTH:
        return None
    lanes = num(tags.get("lanes"))
    if lanes and cls != "service":
        return max(lanes * 3.2 + 0.6, 4.0)
    width = ROAD_WIDTH[cls]
    if tags["highway"].endswith("_link"):
        return min(width, 5.5)
    return min(width, 7.0) if tags.get("oneway") == "yes" else width
