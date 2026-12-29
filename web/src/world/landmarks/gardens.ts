/**
 * Cinnamon Gardens and Kollupitiya: Independence Memorial Hall, Nelum Pokuna, the National Museum, the Planetarium, the Arcade at
 * Independence Square and St Michael's Church. Outlines are the mapped ones; heights and details are read off photographs.
 */
import { ShapeUtils, Vector2 } from 'three'
import { MeshBuilder } from '../../kit/MeshBuilder'
import { circle, edge, facing, lerp, middle, rect, scaled, TAU, type Landmark, type P2, type Ring, type Site, type Vec3 } from './site'

/** Points in metres along and across a building, for things that stand in rows. */
const axes = (x: number, z: number, turn: number) => (u: number, v: number): P2 => [x + Math.cos(turn) * u - Math.sin(turn) * v, z + Math.sin(turn) * u + Math.cos(turn) * v]

/** Roof over a hole-ridden outline, and the walls of the courts inside. */
function courts(s: Site, ring: Ring, holes: Ring[], y: number, roof: string, wall: Parameters<Site['walls']>[1]) {
  const all = [ring, ...holes].flat()
  s.use({ color: roof, skin: 'slab' })
  s.top = y
  const v = all.map(([x, z]) => s.vert(x, y, z, [0, 1, 0]))
  for (const [a, b, c] of ShapeUtils.triangulateShape(ring.map((p) => new Vector2(...p)), holes.map((h) => h.map((p) => new Vector2(...p))))) {
    const up = (all[b][1] - all[a][1]) * (all[c][0] - all[a][0]) - (all[b][0] - all[a][0]) * (all[c][1] - all[a][1]) > 0
    if (up) s.tri(v[a], v[b], v[c])
    else s.tri(v[a], v[c], v[b])
  }
  // Running the other way round, the walls of a court face its middle.
  for (const h of holes) s.walls([[0, h], [y, h]], wall)
}

/** A guardian lion, lying or sitting, that looks along `turn`. */
function lion(s: Site, x: number, z: number, y: number, turn: number, k: number, color: string, sitting = false) {
  const at = axes(x, z, turn), [hx, hz] = at(0.62 * k, 0), [bx, bz] = at(-0.25 * k, 0), rise = sitting ? 0.55 * k : 0
  s.block(x, z, 2.1 * k, 0.95 * k, y, y + 0.16 * k, turn, color)
  s.lathe(bx, bz, [[0.46 * k, y + 0.16 * k], [0.5 * k, y + 0.5 * k], [0.36 * k, y + 0.86 * k + rise * 0.4], [0.05 * k, y + 0.98 * k + rise * 0.6]], { color }, 9)
  s.lathe(...at(0.35 * k, 0), [[0.4 * k, y + 0.16 * k], [0.42 * k, y + 0.8 * k + rise], [0.2 * k, y + 1.05 * k + rise]], { color }, 9)
  s.lathe(hx, hz, [[0.14 * k, y + 0.78 * k + rise], [0.36 * k, y + 0.95 * k + rise], [0.38 * k, y + 1.25 * k + rise], [0.2 * k, y + 1.5 * k + rise], [0.02, y + 1.55 * k + rise]], { color }, 9)
  const [mx, mz] = at(0.98 * k, 0)
  s.block(mx, mz, 0.3 * k, 0.34 * k, y + 0.95 * k + rise, y + 1.2 * k + rise, turn, color)
  for (const side of [-1, 1]) { const [px, pz] = at(0.75 * k, 0.27 * k * side); s.block(px, pz, sitting ? 0.24 * k : 0.9 * k, 0.22 * k, y + 0.16 * k, y + (sitting ? 0.9 : 0.36) * k, turn, color) }
}

/** Concrete version of the audience hall in Kandy: carved pillars under a tiled roof of two pitches, on a plinth guarded by lions. */
export const independenceHall: Landmark = (s, place) => {
  const STONE = '#b9b09a', DARK = '#a89c84', PILLAR = '#ab9a7c', PLASTER = '#cfc8b8', LION = '#8f8a7d'
  const [x, z] = middle(place.ring('hall')), turn = Math.atan2(44.1, 32.1), at = axes(x, z, turn), box = (w: number, d: number) => rect(x, z, w, d, turn)
  // Three broad steps, then the plinth with its mouldings and corner piers.
  for (let i = 0; i < 3; i++) s.walls([[i * 0.22, box(68 - i * 2.2, 36 - i * 2.2)], [i * 0.22 + 0.22, box(68 - i * 2.2, 36 - i * 2.2)]], { color: DARK }).lid(box(68 - i * 2.2, 36 - i * 2.2), i * 0.22 + 0.22, STONE)
  const plinth = box(60, 28), floor = 3
  s.walls([[0.6, plinth], [floor, plinth]], { color: STONE }).lid(plinth, floor, '#c2bba9').hoop(plinth, 0.45, 0.2, 0.6, 1.1, DARK).hoop(plinth, 0.3, 0.6, floor - 0.2, floor + 0.12, STONE)
  for (const f of [0, 1, 2, 3].map((i) => edge(plinth, i))) for (let u = 5; u < f.length - 4; u += 4.6) s.use({ color: DARK }).box(f, u, u + 2.6, 1.55, 2.35, 0, 0.07, 'k')
  for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [px, pz] = at(i * 29.4, k * 13.4)
    s.block(px, pz, 3.2, 3.2, 0.6, floor + 0.5, turn, STONE).hoop(rect(px, pz, 3.2, 3.2, turn), 0.25, 0.2, floor + 0.3, floor + 0.6, DARK)
    s.lathe(px, pz, [[0.6, floor + 0.6], [1.05, floor + 1.0], [1.2, floor + 1.5], [1.0, floor + 2.0], [0.55, floor + 2.25], [0.45, floor + 2.4], [0.1, floor + 2.7]], { color: LION }, 14) // punkalasa, the urn of plenty
  }
  for (const [i, half] of [[0, 3.4], [1, 5], [2, 3.4], [3, 5]] as const) {
    const f = edge(plinth, i), m = f.length / 2
    s.steps(f, m - half, m + half, floor, 4, STONE, 10).use({ color: DARK }).box(f, m - half - 0.7, m - half, 0, 2, 0, 3.6, 'kb').box(f, m + half, m + half + 0.7, 0, 2, 0, 3.6, 'kb')
  }
  // Lions face outwards all along the lowest step.
  for (const f of [0, 1, 2, 3].map((i) => edge(box(66, 34), i))) {
    const n = Math.round(f.length / 5.4)
    for (let i = 0; i <= n; i++) { const u = lerp(1.2, f.length - 1.2, i / n); if (Math.abs(u - f.length / 2) > 6.4) { const p = MeshBuilder.at(f, u, 0, -0.3); lion(s, p[0], p[2], 0.44, Math.atan2(f.nz, f.nx), 0.8, LION, i === 0) } }
  }
  // Corner towers and four rows of square pillars that turn octagonal between the carved blocks.
  const top = 10
  for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [px, pz] = at(i * 22, k * 6.9); s.block(px, pz, 4, 3.6, floor, top, turn, PLASTER).hoop(rect(px, pz, 4, 3.6, turn), 0.25, 0.1, top - 0.9, top - 0.5, DARK).hoop(rect(px, pz, 4, 3.6, turn), 0.2, 0.1, floor, floor + 0.5, STONE) }
  for (let i = 0; i < 15; i++) for (const v of [-7.7, -4.6, 4.6, 7.7]) {
    if (i === 0 || i === 14) continue // the corner towers
    const [px, pz] = at(lerp(-22, 22, i / 14), v)
    s.block(px, pz, 0.78, 0.78, floor, floor + 1.6, turn, PLASTER)
    s.walls([[floor + 1.6, circle(px, pz, 0.36, 8, turn)], [floor + 5.4, circle(px, pz, 0.33, 8, turn)]], { color: PILLAR })
    for (const [a, b] of [[2.2, 2.9], [3.7, 4.4], [5, 5.5]]) s.block(px, pz, 0.8, 0.8, floor + a, floor + b, turn, PILLAR)
    for (const [w, y] of [[1.3, 5.5], [2, 5.9], [2.7, 6.3]]) s.block(px, pz, w, 0.46, floor + y, floor + y + 0.42, turn, PILLAR).block(px, pz, 0.46, w, floor + y, floor + y + 0.42, turn, PILLAR)
  }
  for (const i of [-1, 1]) for (const v of [-2.6, 0, 2.6]) { const [px, pz] = at(i * 22, v); s.block(px, pz, 0.78, 0.78, floor, top - 0.6, turn, PILLAR).block(px, pz, 0.5, 2.2, top - 1.2, top - 0.6, turn, PILLAR) }
  s.hoop(box(46, 17), 0, 1, top - 0.6, top, PLASTER)
  s.lid(box(54, 22), top, '#e9e5da', 'concrete', true)
  // Shallow at the eaves, steep above, with a cut white fringe along the edge.
  const eaves = box(54.4, 22.2), TILE = '#b4502f'
  s.hoop(eaves, 0.06, 0.3, top - 0.1, top + 0.3, '#f1eee6')
  s.fins(eaves, 0.6, 0.3, 0.1, top - 0.42, top, '#f1eee6')
  s.walls([[top + 0.3, eaves], [top + 2.5, box(46, 13.6)]], { color: TILE, skin: 'tile' }).walls([[top + 2.5, box(46, 13.6)], [top + 9.2, box(34.6, 0.3)]], { color: TILE, skin: 'tile' })
  const ridge = [at(-17.3, 0), at(17.3, 0)]
  s.beam([ridge[0][0], top + 9.3, ridge[0][1]], [ridge[1][0], top + 9.3, ridge[1][1]], 0.45, 0.5, '#8d3d25', 'tile')
  for (const [px, pz] of ridge) s.lathe(px, pz, [[0.4, top + 9.2], [0.45, top + 9.7], [0.16, top + 10], [0.28, top + 10.4], [0.08, top + 10.8], [0.02, top + 11.9]], { color: '#6e6a5e' }, 8)
  s.solid(plinth)
  senanayake(s, 2467.5, 2489.2, turn)
}

/** D. S. Senanayake, the first Prime Minister, over a flower-shaped pond before the hall. */
function senanayake(s: Site, x: number, z: number, turn: number) {
  const STONE = '#b7a27c', BRONZE = '#2b2c2f', at = axes(x, z, turn)
  const flower = (r: number): Ring => circle(x, z, r, 48, turn).map(([px, pz], i) => { const k = 1 - 0.13 * Math.abs(Math.cos((i / 48) * TAU * 2)) ** 3; return [x + (px - x) * k, z + (pz - z) * k] })
  s.walls([[0, flower(9.6)], [0.95, flower(9.6)]], { color: STONE, soft: true }).hoop(flower(9.6), 0.15, 0.8, 0.8, 1.05, '#c8b48f', 'concrete', true).lid(flower(8.9), 0.7, '#3f8f96', 'glass')
  s.block(x, z, 6.4, 6.4, 0, 1.3, turn, STONE)
  for (const [w, a, b] of [[4.4, 1.3, 2.1], [3.6, 2.1, 2.7], [3, 2.7, 4.7], [4, 4.7, 5.1]]) s.block(x, z, w, w, a, b, turn, STONE)
  s.walls([[5.1, rect(x, z, 2.3, 2.3, turn)], [10.6, rect(x, z, 1.8, 1.8, turn)]], { color: STONE }).lid(rect(x, z, 1.8, 1.8, turn), 10.6, STONE)
  const up = (u: number, v: number, y: number): Vec3 => { const p = at(u, v); return [p[0], y, p[1]] }
  for (const k of [-1, 1]) s.lathe(...at(0, 0.24 * k), [[0.24, 10.6], [0.2, 11.4], [0.27, 12.3]], { color: BRONZE }, 8).pipe([up(0.05, 0.6 * k, 13.6), up(0, 0.78 * k, 12.9), up(-0.2, 0.55 * k, 12.4)], 0.14, BRONZE, 6)
  s.lathe(x, z, [[0.46, 11.9], [0.44, 12.6], [0.54, 13.4], [0.4, 13.85], [0.14, 13.95], [0.13, 14.1], [0.25, 14.25], [0.27, 14.5], [0.14, 14.72], [0.02, 14.76]], { color: BRONZE }, 12)
  for (const a of [0.25, 0.75, 1.25, 1.75]) { const h = turn + a * Math.PI; lion(s, x + Math.cos(h) * 5.4, z + Math.sin(h) * 5.4, 1.1, h, 1.5, '#a08a63', true); s.block(x + Math.cos(h) * 5.4, z + Math.sin(h) * 5.4, 3.6, 2.2, 0, 1.1, h, STONE) }
  // Flags of the provinces between the statue and the hall.
  for (let i = 0; i < 9; i++) { const [px, pz] = at(13, lerp(-15, 15, i / 8)); s.lathe(px, pz, [[0.09, 0], [0.05, 11.5], [0.12, 11.6], [0.01, 11.8]], { color: '#d3d5d6', skin: 'steel' }, 6) }
  s.solid(circle(x, z, 9.6, 12))
}

/** Bowl of lotus petals: red louvres over glass, and a crown of open steel. */
export const nelumPokuna: Landmark = (s, place) => {
  const rim = place.ring('theatre'), [x, z] = middle(rim), RED = '#a63a24', STEEL = '#6f8a99', PAVING = '#c6bba4'
  /** The bowl leans out by a quarter on the way up. */
  const lean = (y: number) => lerp(0.76, 1, Math.min(1, Math.max(0, (y - 2.4) / 25.6)) ** 0.85), at = (y: number) => scaled(rim, lean(y), [x, z])
  const terrace = circle(x, z, 47, 40)
  s.walls([[0, terrace], [2.4, terrace]], { color: '#a99e88' }).lid(terrace, 2.4, PAVING).hoop(terrace, 0.1, 0.5, 2.3, 2.6, PAVING)
  const rows = [2.4, 7, 12, 17, 21]
  s.walls(rows.map((y) => [y, at(y)] as [number, Ring]), { look: 'darkGlass', color: '#59625f', floor: 4.6 })
  s.lid(at(20.6), 20.6, '#8c8f8e')
  // Louvres stand closer together towards the ground.
  for (let y = 3.2; y < 21; y += 0.62 + Math.max(0, y - 9) * 0.075) s.hoop(at(y), 0.42, -0.1, y, y + 0.3, RED, 'metal')
  for (const y of [21.2, 23.4, 25.6, 27.8]) s.hoop(at(y), 0.18, 0.02, y, y + 0.22, STEEL, 'steel', true)
  const posts = 110, points = (y: number) => { const r = at(y), out: P2[] = []; const n = r.length; for (let i = 0; i < posts; i++) { const k = (i / posts) * n, a = r[Math.floor(k) % n], b = r[(Math.floor(k) + 1) % n]; out.push([lerp(a[0], b[0], k % 1), lerp(a[1], b[1], k % 1)]) } return out }
  const low = points(20.6), high = points(28)
  low.forEach((p, i) => s.beam([p[0], 20.6, p[1]], [high[i][0], 28, high[i][1]], 0.1, 0.1, '#9db4bf', 'steel'))
  // The seams between petals: where the outline comes closest to the middle.
  const far = rim.map((p) => Math.hypot(p[0] - x, p[1] - z)), n = rim.length
  far.forEach((r, i) => {
    if (![1, 2, 3].every((k) => r <= far[(i + k) % n] && r <= far[(i + n - k) % n])) return
    const line = [2.4, 9, 15, 21, 28].map((y): Vec3 => { const p = scaled(rim, lean(y) * 1.008, [x, z])[i]; return [p[0], y, p[1]] })
    for (let k = 0; k + 1 < line.length; k++) s.beam(line[k], line[k + 1], 0.5, 0.5, '#46525a', 'steel')
  })
  // Entrance under a studded canopy, up a wide flight of steps from the road along the park.
  const f = facing(rect(x, z, 74, 74), 0, -1), m = f.length / 2, front = facing(rect(x, z, 92, 92), 0, -1), c = front.length / 2
  s.steps(front, c - 19, c + 19, 2.4, 9, PAVING, 12)
  s.use({ color: '#2b2d30' }).box(f, m - 17, m + 17, 11, 11.9, -8, 10, '').use({ color: '#8d9599', skin: 'steel' }).box(f, m - 17.2, m + 17.2, 11.9, 12.1, -8, 10.2, '')
  for (const u of [-13, -5, 5, 13]) s.beam(MeshBuilder.at(f, m + u, 2.4, 3), MeshBuilder.at(f, m + u * 1.12, 11.2, 7.5), 0.7, 0.9, '#3a4248', 'steel')
  for (let i = -8; i <= 8; i++) if (Math.abs(i) > 1) { const p = MeshBuilder.at(front, c + i * 3.4, 0, 14); s.lathe(p[0], p[2], [[0.1, 0], [0.05, 13], [0.14, 13.1], [0.01, 13.3]], { color: '#c9ced0', skin: 'steel' }, 6) }
  s.solid(circle(x, z, 47, 24))
}

/** White Italianate front of 1877 by James Smither: arcades between pavilions, a porch and MUSEUM over the middle. */
export const nationalMuseum: Landmark = (s) => {
  const WHITE = '#f1f0eb', TRIM = '#fbfaf6', EAVES = 13, body: Ring = [[1715.4, 1863.7], [1729.4, 1866.2], [1726.6, 1881.4], [1780.6, 1891], [1783.5, 1875.1], [1797.1, 1877.5], [1803.6, 1842.1], [1796.7, 1840.8], [1798.1, 1833.1], [1806.7, 1834.7], [1814.5, 1792.1], [1792.2, 1788.1], [1793.1, 1782.7], [1753.2, 1775.5], [1752.2, 1781.5], [1731.6, 1777.8], [1724.1, 1819.1], [1731.7, 1820.4], [1730.4, 1827.7], [1722.2, 1826.2]]
  const wound = (r: Ring) => (r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1] }, 0) > 0 ? r : [...r].reverse()), ring = wound(body)
  const holes: Ring[] = [[[1737.3, 1863.8], [1742.9, 1835.6], [1783.8, 1843.5], [1778.4, 1870.9], [1762.2, 1867.8], [1763.5, 1861.2], [1752.8, 1859.2], [1751.4, 1866.6]], [[1747.5, 1817.3], [1751.6, 1796.1], [1790.8, 1803.5], [1786.8, 1824.7]]].map((r) => wound(r as Ring).reverse())
  s.walls([[0, ring], [EAVES, ring]], { look: 'arched', color: WHITE, floor: 6.5 }, ({ nx, nz, length }) => (nz > 0.9 && nx < 0 && length > 50 ? false : undefined))
  courts(s, ring, holes, EAVES, '#cfccc2', { look: 'arcade', color: WHITE, floor: 6.5 })
  s.hoop(ring, 0.45, 0.2, 6.2, 6.7, TRIM).hoop(ring, 0.7, 0.3, 12.3, EAVES, TRIM).hoop(ring, 0.3, 0.1, 0, 0.9, '#6f7377').balustrade(ring, EAVES, TRIM, 1.2)
  const f = edge(ring, ring.findIndex((_, i) => { const e = edge(ring, i); return e.length > 50 && e.nz > 0.9 })), m = f.length / 2
  const urn = (u: number, y: number, d: number) => { const p = MeshBuilder.at(f, u, 0, d); s.lathe(p[0], p[2], [[0.32, y], [0.2, y + 0.3], [0.48, y + 0.8], [0.42, y + 1.1], [0.14, y + 1.3], [0.22, y + 1.5], [0.02, y + 1.8]], { color: TRIM }, 9) }
  // Middle and corner pavilions stand forward; open arcades fill the bays between them.
  const face = (u0: number, u1: number, look: 'arched' | 'arcade', d = 0) => s.panel(f, u0, u1, 0, EAVES, -0.6, d, { look, color: WHITE, floor: 6.5 })
  face(0, f.length, 'arcade', 0.02)
  for (const [u, half] of [[7.4, 5], [m, 6.6], [f.length - 7.4, 5]]) {
    face(u - half, u + half, 'arched', 1.1)
    for (const k of [-1, 1]) for (const [w, a] of [[0.45, half - 0.5], [0.3, half - 1.6]]) s.use({ color: TRIM }).box(f, u + k * a - w, u + k * a + w, 0.9, 12.3, 1.1, 1.35, 'k')
    for (const [y0, y1] of [[6.2, 6.7], [12.3, 13]]) s.use({ color: TRIM }).box(f, u - half - 0.3, u + half + 0.3, y0, y1, 0, 1.8, 'k')
    s.use({ color: WHITE }).box(f, u - half, u + half, EAVES, 14.4, -2.4, 1.1, '').pediment(f, u - half - 0.3, u + half + 0.3, 14.4, u === m ? 2.5 : 1.9, 3.5, TRIM, '#d8d5cb', 1.2)
    for (const k of [-1, 1]) urn(u + k * (half + 0.1), 14.4, 0.9)
  }
  s.letters(f, m, 13.7, 6, 'MUSEUM', '#33363a', 1.24)
  const flag = MeshBuilder.at(f, m, 0, 0.4)
  s.lathe(flag[0], flag[2], [[0.07, 16.8], [0.04, 21], [0.01, 21.2]], { color: '#c8cccd', skin: 'steel' }, 6)
  // Porch of three arches with a terrace on top.
  const porch = MeshBuilder.at(f, m, 0, 3.8), hall = rect(porch[0], porch[2], 12.4, 5.6, Math.atan2(-f.tz, -f.tx))
  s.walls([[0, hall], [6.4, hall]], { look: 'arcade', color: WHITE, floor: 6.4 }).lid(hall, 6.4, '#d9d6cc').hoop(hall, 0.45, 0.2, 6, 6.5, TRIM).balustrade(hall, 6.5, TRIM, 1.1)
  s.solid(ring)
  s.solid(hall)
}

/** Folded concrete tent of 1965, a lotus bud on twenty points. */
export const planetarium: Landmark = (s, place) => {
  const ring = place.ring('dome'), [x, z] = middle(ring), R = Math.max(...ring.map((p) => Math.hypot(p[0] - x, p[1] - z))), PINK = '#cbbab0', FOLDS = 20
  /** Radius of the ridges at a height, straight from the feet to the neck. */
  const r = (y: number) => lerp(R, 4.4, y / 21), P = (a: number, k: number, y: number): Vec3 => [x + Math.cos(a) * r(y) * k, y, z + Math.sin(a) * r(y) * k]
  const step = TAU / FOLDS, spring = 7.2
  s.lathe(x, z, [[14.4, 0], [14.4, spring + 1]], { look: 'darkGlass', color: '#3e4a45', floor: 4, soft: true }, 32)
  s.use({ color: PINK })
  s.top = 22
  /** Triangle lit from outside, whichever way its corners run. */
  const plate = (a: Vec3, b: Vec3, c: Vec3) => {
    const p = b.map((v, i) => v - a[i]), q = c.map((v, i) => v - a[i]), n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...n) || 1
    const out = n[0] * (a[0] - x) + n[2] * (a[2] - z) + n[1] * 2 > 0 ? 1 : -1, N = n.map((v) => (v / l) * out) as Vec3, v = [a, b, c].map((t) => s.vert(...t, N, Math.hypot(t[0] - x, t[2] - z), t[1]))
    if (out > 0) s.tri(v[0], v[1], v[2])
    else s.tri(v[0], v[2], v[1])
  }
  for (let i = 0; i < FOLDS; i++) {
    const a = i * step, valley = (k: number) => a + (k * step) / 2
    for (const k of [-1, 1]) {
      plate(P(a, 1, spring), P(a, 1, 21), P(valley(k), 0.9, 21))
      plate(P(a, 1, spring), P(valley(k), 0.9, 21), P(valley(k), 0.9, spring))
      plate(P(a, 1, 0), P(a, 1, spring), P(valley(k), 0.9, spring)) // legs: the gaps between them are the doors
    }
    // Hoods over the vents, in rows that shift from fold to fold.
    for (const y of i % 2 ? [8.4, 13, 17.6] : [10.6, 15.4]) { const c = P(a + step / 2, 0.94, y), w = r(y) * step * 0.42, f = { x: c[0], z: c[2], nx: Math.cos(a + step / 2), nz: Math.sin(a + step / 2), tx: -Math.sin(a + step / 2), tz: Math.cos(a + step / 2), length: 0 }; s.use({ color: '#b9a79d' }).box(f, -w / 2, w / 2, y, y + 0.18, -0.6, 0.7, 'k').use({ color: PINK }) }
    const q = (rad: number, y: number): Vec3 => [x + Math.cos(a) * rad, y, z + Math.sin(a) * rad]
    s.beam(q(4.3, 20.4), q(5.6, 23.4), 0.62, 0.42, PINK).beam(q(5.6, 23.4), q(6.3, 25.4), 0.34, 0.26, PINK)
    s.use({ color: PINK })
    s.top = 22
  }
  s.lid(circle(x, z, 4.3, FOLDS), 21, '#a99a91')
  s.solid(circle(x, z, 15, 16))
}

/** Former Auditor General's office, opened in 2014 as a shopping arcade: two arcaded storeys in white, dark roofs, a clock tower. */
export const arcadeSquare: Landmark = (s, place) => {
  const WHITE = '#f2f1ed', TRIM = '#fbfbf8', ROOF = '#3d4144', ring = place.ring('arcade'), EAVES = 10.4
  s.walls([[0, ring], [EAVES, ring]], { look: 'arcade', color: WHITE, floor: 5.2 }).lid(ring, EAVES, '#55595b').hoop(ring, 0.35, 0.1, 4.9, 5.35, TRIM).hoop(ring, 0.8, 0.2, EAVES - 0.45, EAVES + 0.1, TRIM).hoop(ring, 0.25, 0.1, 0, 0.7, '#d9d8d2')
  const turn = Math.atan2(52, 37)
  for (const [x, z, w, d] of [[2614, 2690.5, 60, 20.5], [2657, 2669, 74, 19.5]]) s.hip(rect(x, z, w, d, turn), EAVES + 0.1, 4.6, { color: ROOF, skin: 'tile', over: 0.2, wall: WHITE })
  s.hip(rect(2637, 2680, 30, 14, turn - Math.PI / 2), EAVES + 0.1, 3.4, { color: ROOF, skin: 'tile', over: 0.2, wall: WHITE })
  // Clock tower with a bulging roof of zinc.
  const [x, z] = [2637, 2680], sq = (w: number) => rect(x, z, w, w, turn)
  s.walls([[EAVES, sq(8)], [17.6, sq(8)]], { look: 'arched', color: WHITE, floor: 7 }).hoop(sq(8), 0.35, 0.1, 11.4, 12, TRIM).hoop(sq(8), 0.8, 0.2, 17, 18, TRIM).lid(sq(9.4), 18, TRIM)
  const soft = (w: number, k: number): Ring => circle(x, z, 1, 32, turn).map(([px, pz]) => { const c = px - x, e = pz - z, a = Math.atan2(e, c) - turn, r = (w / 2) * lerp(1, 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), k); return [x + c * r, z + e * r] })
  s.walls([[18, soft(8, 0.7)], [20, soft(7.9, 0.6)], [22.4, soft(7.2, 0.5)], [24.6, soft(5.8, 0.4)], [26.4, soft(3.9, 0.2)], [27.2, soft(2.6, 0)]], { color: '#c3c8ca', skin: 'metal', soft: true }).lid(soft(2.6, 0), 27.2, '#b1b6b8')
  s.railing(soft(2.5, 0), 27.2, 1, '#8b9092', 0.6)
  for (let i = 0; i < 4; i++) {
    const f = edge(sq(7.4), i), c = MeshBuilder.at(f, f.length / 2, 0, 0), disc = (r: number, d: number, color: string, look?: 'dial') => s.gable({ ...f, x: c[0], z: c[2] }, Array.from({ length: 20 }, (_, k): [number, number] => [Math.cos((k / 20) * TAU) * r, 21 + Math.sin((k / 20) * TAU) * r]), { color, look }, d)
    disc(1.5, 0.55, TRIM)
    disc(1.15, 0.62, '#23272b')
    disc(1.02, 0.66, '#f3f1e8', 'dial')
    const g = { ...f, x: c[0], z: c[2] }
    s.use({ color: '#1b1d20' }).box(g, -0.05, 0.05, 21, 21.85, 0.66, 0.72, 'k').box(g, -0.6, 0.04, 20.95, 21.05, 0.66, 0.72, 'k')
  }
  s.solid(ring)
}

/** Church of St Michael and All Angels, Polwatte: rubble walls with white dressings under one steep tiled roof. */
export const stMichaels: Landmark = (s, place) => {
  const RUBBLE = '#a08b6e', WHITE = '#e6e1d3', TILE = '#a8573a', ring = place.ring('church'), turn = Math.atan2(-10.7, 48.2), at = axes(787, 1498.2, turn)
  s.walls([[0, ring], [5.6, ring]], { look: 'arched', color: RUBBLE, floor: 5.6 }).lid(ring, 5.6, '#8a7f6c').hoop(ring, 0.25, 0.35, 5.3, 6.3, WHITE, 'concrete', true).hoop(ring, 0.25, 0.1, 0, 0.9, '#6c7680')
  s.fins(ring, 5.4, 1, 0.8, 0, 4.6, RUBBLE, 'stone')
  const nave = rect(...at(0.4, 1.6), 49.5, 11.4, turn)
  s.walls([[0, nave], [9.4, nave]], { look: 'arched', color: RUBBLE, floor: 4.7 }).hip(nave, 9.4, 6.4, { hip: 0, over: 0.3, color: TILE, wall: RUBBLE })
  // West front: a gable between stepped buttresses, a deep arch below and a cross on top.
  const f = facing(nave, -Math.cos(turn), -Math.sin(turn)), m = f.length / 2
  s.gable(f, [[-0.2, 0], [f.length + 0.2, 0], [f.length + 0.2, 10.2], [m, 17.2], [-0.2, 10.2]], { color: RUBBLE, skin: 'stone' }, 0.4)
  for (const k of [0, 1]) s.beam(MeshBuilder.at(f, k * f.length, 10.3, 0.3), MeshBuilder.at(f, m, 17.4, 0.3), 1, 0.45, WHITE)
  for (const u of [0.4, 2.9, f.length - 2.9, f.length - 0.4]) for (const [h, d] of [[5, 2], [8.6, 1.4], [12, 0.9]]) s.use({ color: d > 1.5 ? RUBBLE : WHITE, skin: d > 1.5 ? 'stone' : 'concrete' }).box(f, u - 0.55, u + 0.55, 0, h, 0, d, 'k')
  const arch = (half: number, y: number, tip: number): [number, number][] => [[m - half, 0], [m + half, 0], ...Array.from({ length: 9 }, (_, i): [number, number] => { const a = (i / 8) * Math.PI; return [m + Math.cos(a) * half, y + Math.sin(a) * tip] })]
  s.gable(f, arch(2.3, 3.4, 2.4), { color: WHITE }, 0.5).gable(f, arch(1.8, 3.3, 2), { color: '#2f3336', skin: 'dark' }, 0.56).gable(f, arch(1.6, 10.6, 2).map(([u, y]) => [u, Math.max(y, 7.6)]), { color: WHITE }, 0.5).gable(f, arch(1.25, 10.5, 1.7).map(([u, y]) => [u, Math.max(y, 8)]), { color: '#39444a', skin: 'dark' }, 0.56)
  const c = MeshBuilder.at(f, m, 0, 0.3)
  s.block(c[0], c[2], 0.32, 0.32, 17.4, 19.6, turn, WHITE).block(c[0], c[2], 0.3, 1.3, 18.6, 18.9, turn, WHITE)
  // Porch towards the road, with a white parapet.
  const [px, pz] = at(-1, -6.8), porch = rect(px, pz, 6.4, 6, turn)
  s.walls([[0, porch], [5.8, porch]], { look: 'arcade', color: RUBBLE, floor: 5.8 }).lid(porch, 5.8, '#8a7f6c').hoop(porch, 0.3, 0.4, 5.5, 6.6, WHITE, 'concrete', true)
  s.solid(ring)
}
