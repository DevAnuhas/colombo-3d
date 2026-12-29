/** How high the city is: the tallest thing over every patch of 2 m, for whoever flies above it or stands on it. */

const PATCH = 2 // metres
const LOW = 2 // metres; nobody lands on anything lower
const STEP = 1.2 // the highest edge one gets up onto
const HALF = 4096
const pack = (i: number, j: number) => (i + HALF) * HALF * 2 + j + HALF

/** Heights to hand over: which patch, and how many centimetres. */
export class Cover {
  private readonly tops = new Map<number, number>()
  /** Triangles in world metres, x, y and z of every corner in `points`. */
  add(points: ArrayLike<number>, index: ArrayLike<number>, from = 0) {
    const { tops } = this
    for (let t = from; t < index.length; t += 3) {
      const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3, ay = points[a + 1], by = points[b + 1], cy = points[c + 1]
      if (Math.max(ay, by, cy) < LOW) continue
      const ax = points[a], az = points[a + 2], bx = points[b], bz = points[b + 2], cx = points[c], cz = points[c + 2]
      const i0 = Math.ceil(Math.min(ax, bx, cx) / PATCH - 0.5), i1 = Math.floor(Math.max(ax, bx, cx) / PATCH - 0.5)
      if (i0 > i1) continue
      const j0 = Math.ceil(Math.min(az, bz, cz) / PATCH - 0.5), j1 = Math.floor(Math.max(az, bz, cz) / PATCH - 0.5), area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
      if (j0 > j1 || Math.abs(area) < 1e-4) continue
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const x = (i + 0.5) * PATCH, z = (j + 0.5) * PATCH
        const u = ((bx - x) * (cz - z) - (cx - x) * (bz - z)) / area, v = ((cx - x) * (az - z) - (ax - x) * (cz - z)) / area, w = 1 - u - v
        if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue
        const y = u * ay + v * by + w * cy, key = pack(i, j)
        if (y >= LOW && y * 100 > (tops.get(key) ?? 0)) tops.set(key, y * 100)
      }
    }
    return this
  }
  finish() {
    const out = new Uint32Array(this.tops.size * 2)
    let n = 0
    for (const [key, top] of this.tops) { out[n++] = key; out[n++] = Math.round(top) }
    return out
  }
}

export class Roofs {
  private readonly tops: Uint16Array
  private readonly i0: number
  private readonly j0: number
  private readonly wide: number
  private readonly deep: number
  constructor({ tileSize, grid: { x0, z0, nx, nz } }: { tileSize: number; grid: { x0: number; z0: number; nx: number; nz: number } }) {
    this.i0 = Math.floor(x0 / PATCH)
    this.j0 = Math.floor(z0 / PATCH)
    this.wide = Math.ceil((nx * tileSize) / PATCH) + 1
    this.deep = Math.ceil((nz * tileSize) / PATCH) + 1
    this.tops = new Uint16Array(this.wide * this.deep)
  }
  /** What stands somewhere stays there, so a tile that leaves may leave its roofs behind. */
  write(list: Uint32Array) {
    for (let n = 0; n < list.length; n += 2) {
      const i = Math.floor(list[n] / (HALF * 2)) - HALF - this.i0, j = (list[n] % (HALF * 2)) - HALF - this.j0
      if (i < 0 || j < 0 || i >= this.wide || j >= this.deep) continue
      const at = j * this.wide + i
      this.tops[at] = Math.max(this.tops[at], list[n + 1])
    }
  }
  private patch(i: number, j: number) { return i < 0 || j < 0 || i >= this.wide || j >= this.deep ? 0 : this.tops[j * this.wide + i] / 100 }
  /** The tallest thing here, 0 where there is only ground. */
  at(x: number, z: number) { return this.patch(Math.floor(x / PATCH) - this.i0, Math.floor(z / PATCH) - this.j0) }
  /** The roof under something `near` metres up, or 0. A sloping one is as smooth as it looks. */
  under(x: number, z: number, near: number) {
    if (near < LOW) return 0
    const top = this.at(x, z)
    if (!top || top > near + STEP) return 0
    const u = x / PATCH - 0.5 - this.i0, v = z / PATCH - 0.5 - this.j0, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j
    const a = this.patch(i, j), b = this.patch(i + 1, j), c = this.patch(i, j + 1), d = this.patch(i + 1, j + 1)
    return Math.max(a, b, c, d) - Math.min(a, b, c, d) > 1.6 ? top : (a * (1 - f) + b * f) * (1 - g) + (c * (1 - f) + d * f) * g
  }
}
