"""Heights measured from space: Google Open Buildings 2.5D Temporal, mid 2023, cut to the map -> data/satellite.npz.

Sentinel-2 pictures turned into a height for every half metre, good to about four metres on the ground. That is too soft
for the shape of a roof and fine for how many floors a building has. CC BY 4.0.
Run by fetch.sh: uv run --with rasterio, which nothing else in the pipeline needs.
"""

import json
import sys
import urllib.request

import numpy as np
import rasterio
from rasterio.windows import Window

from common import DATA, EXTENT, LAT0, LNG0

BUCKET = "https://storage.googleapis.com/open-buildings-temporal-data/v1/"
CELL = 1.0  # metres of a cell in the result
UTM = 32644

to_utm = __import__("pyproj").Transformer.from_crs(f"+proj=aeqd +lat_0={LAT0} +lon_0={LNG0} +units=m", UTM, always_xy=True)
x0, z0, x1, z1 = EXTENT.bounds
e, n = to_utm.transform([x0, x1, x0, x1], [-z0, -z0, -z1, -z1])
west, north = np.floor(min(e)) - 20, np.ceil(max(n)) + 20
wide, high = int(max(e) - west + 20), int(north - min(n) + 20)
out = np.full((2, high, wide), np.nan, "f4")  # height, presence

manifest = json.load(urllib.request.urlopen(f"{BUCKET}manifests/3b_EPSG_{UTM}_2023_06_30.json", timeout=60))
for s in manifest["tilesets"][0]["sources"]:
    a, size = s["affineTransform"], s["dimensions"]
    step, left, top = a["scaleX"], a["translateX"], a["translateY"]
    w, t = max(west, left), min(north, top)
    r, b = min(west + wide, left + size["width"] * step), max(north - high, top - size["height"] * step)
    if w >= r or b >= t:
        continue
    print("satellite: reading", s["uris"][0], f"{r - w:.0f} x {t - b:.0f} m", file=sys.stderr, flush=True)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"), rasterio.open(f"/vsicurl/{BUCKET}geotiffs/3{s['uris'][0]}") as f:
        cols, rows = int((r - w) / CELL), int((t - b) / CELL)
        part = f.read([2, 3], window=Window((w - left) / step, (top - t) / step, (r - w) / step, (t - b) / step), out_shape=(2, rows, cols)).astype("f4")
    part[part < -90] = np.nan
    i, k = int(north - t), int(w - west)
    out[:, i:i + rows, k:k + cols] = part

if np.isnan(out[0]).mean() > 0.9:
    sys.exit("satellite: nothing there, check the manifest")
np.savez_compressed(DATA / "satellite.npz", height=out[0], presence=out[1], west=west, north=north)
print(f"satellite: {wide} x {high} m, highest {np.nanmax(out[0]):.0f} m")
