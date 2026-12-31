/** Port City as it was at the end of 2026: the Friendship Bridge, the thatched beach clubs, the marina, and the stage and the shed of the parties. */
import { Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three'
import type { Hero } from '../tiles/format'
import type { P2 } from './landmarks/site'
import { Model, type Finish } from './model'
import { random } from './plants'
import { beach, from, SHED, yard, type Venue } from './venues'

type P3 = [number, number, number]
/** Something to put up: where, turned how far, and the walls one bumps into, as x0, z0, x1, z1 repeated. */
export interface Piece { name: string; geometry: BufferGeometry; at: P2; turn: number; walls: number[]; posts?: number[] }

export const WHITE: Finish = { color: '#f1f2f0', rough: 0.45, glow: 3 }, CONCRETE: Finish = { color: '#d5d3cc', rough: 0.85 }, CABLE: Finish = { color: '#dfe3e5', rough: 0.35, metal: 0.3 }
export const THATCH: Finish = { color: '#8d7448', rough: 0.98 }, THATCH2: Finish = { color: '#866d42', rough: 0.98 }, TIMBER: Finish = { color: '#6d4a2e', rough: 0.8 }, SHEET: Finish = { color: '#a3a8a9', rough: 0.5, metal: 0.3 }
export const STEEL: Finish = { color: '#8d9398', rough: 0.4, metal: 0.6 }, BLACK: Finish = { color: '#121316', rough: 0.7 }, DECK: Finish = { color: '#1c1d21', rough: 0.85 }, GRILLE: Finish = { color: '#24262b', rough: 0.9 }, BULB: Finish = { color: '#fff1cf', rough: 0.4, glow: 1 }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const p = new Vector3(), q = new Vector3(), turned = new Quaternion(), AHEAD = new Vector3(0, 0, 1), ONE = new Vector3(1, 1, 1)
/** Draw something along z from one point to another. */
function between(m: Model, a: P3, b: P3, draw: (length: number) => void) {
  q.set(...b).sub(p.set(...a))
  const length = q.length()
  m.inside(new Matrix4().compose(new Vector3(...a), turned.clone().setFromUnitVectors(AHEAD, q.normalize()), ONE), () => draw(length))
}
const bar = (m: Model, a: P3, b: P3, r: number, f: Finish) => between(m, a, b, (l) => m.box([r * 2, r * 2, l], [0, 0, l / 2], f))
/** Stage scaffolding: four tubes and what keeps them apart. */
export function truss(m: Model, a: P3, b: P3, w = 0.42) {
  const h = w / 2
  between(m, a, b, (l) => {
    for (const x of [-h, h]) for (const y of [-h, h]) m.box([0.05, 0.05, l], [x, y, l / 2], STEEL)
    const n = Math.max(2, Math.round(l / (w * 1.9))), step = l / n
    for (let i = 0; i < n; i++) for (const [x, turn] of [[-h, 1], [h, -1]]) m.box([0.03, 0.03, Math.hypot(step, w)], [x, 0, (i + 0.5) * step], STEEL, [Math.atan2(w, step) * (i % 2 ? 1 : -1) * turn, 0, 0])
  })
}

/** The footbridge over the mouth of the canal: a white arch on its landward side holds the curved deck. 137 metres span, 25 high. */
function friendshipBridge(): Piece {
  const path: P2[] = [[-931, -43.4], [-915.8, -40.3], [-899.7, -38.8], [-886.9, -39.5], [-873.6, -41.8], [-857.5, -46.6], [-842.4, -53.7], [-830.3, -61.2], [-816.9, -72.7], [-807.6, -82.7]], at: P2 = [-870, -60], m = new Model()
  const [ax, az] = path[0], [bx, bz] = path.at(-1)!, l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l, nx = tz, nz = -tx // the side of the canal
  const spot = (u: number, side: number): P2 => [ax + tx * u + nx * side - at[0], az + tz * u + nz * side - at[1]]
  const middle = (t: number): P3 => { const [x, z] = spot(lerp(5, l - 5, t), 9 + 10 * Math.sin(Math.PI * t)); return [x, 25 * (1 - Math.abs(2 * t - 1) ** 2.3), z] }
  const N = 40, S = 16, rings: P3[][] = []
  for (let i = 0; i <= N; i++) {
    const t = i / N, c = middle(t), r = lerp(2.5, 1.25, Math.sin(Math.PI * t) ** 0.6)
    p.set(...middle(Math.min(1, t + 0.01))).sub(q.set(...middle(Math.max(0, t - 0.01)))).normalize()
    const out = new Vector3(nx, 0, nz).addScaledVector(p, -(p.x * nx + p.z * nz)).normalize(), up = new Vector3().crossVectors(p, out)
    rings.push(Array.from({ length: S }, (_, k) => { const a = (k / S) * Math.PI * 2; return [c[0] + (out.x * Math.cos(a) + up.x * Math.sin(a)) * r, c[1] + (out.y * Math.cos(a) + up.y * Math.sin(a)) * r, c[2] + (out.z * Math.cos(a) + up.z * Math.sin(a)) * r] }))
  }
  m.loft(rings, WHITE)
  const posts: number[] = []
  for (const t of [0, 1]) {
    const [x, , z] = middle(t)
    m.cylinder(2.75, 3.9, 5.4, [x, 2.6, z], CONCRETE, undefined, 28).ball(2.75, [x, 5.3, z], CONCRETE, [1, 0.35, 1], 28).cylinder(5.6, 5.8, 0.34, [x, 0.17, z], { color: '#c9c6bd', rough: 0.9 }, undefined, 32)
    posts.push(x + at[0], z + at[1], 3.8)
  }
  // The deck: brown boards, and a steel edge the cables are fixed to.
  const along = path.slice(1).map(([x, z], i) => Math.hypot(x - path[i][0], z - path[i][1])), whole = along.reduce((a, b) => a + b)
  const on = (t: number, side: number): P3 => {
    let d = t * whole, i = 0
    while (i < along.length - 1 && d > along[i]) d -= along[i++]
    const [a, b] = [path[i], path[i + 1]], k = d / along[i], dx = (b[0] - a[0]) / along[i], dz = (b[1] - a[1]) / along[i]
    return [lerp(a[0], b[0], k) + dz * side - at[0], 0, lerp(a[1], b[1], k) - dx * side - at[1]]
  }
  const strip = (s0: number, s1: number, y0: number, y1: number, f: Finish) => m.loft(Array.from({ length: 33 }, (_, i) => { const a = on(i / 32, s0), b = on(i / 32, s1); return [[a[0], y0, a[2]], [a[0], y1, a[2]], [b[0], y1, b[2]], [b[0], y0, b[2]]] as P3[] }), f, { smooth: false })
  strip(-1.55, 1.55, 0.02, 0.15, { color: '#6b4335', rough: 0.75 })
  for (let i = 0; i < 16; i++) {
    const t = lerp(0.14, 0.86, i / 15), a = on(t, 1.75), c = middle(lerp(0.2, 0.8, i / 15))
    a[1] = 0.5
    bar(m, a, c, 0.045, CABLE)
  }
  for (const s of [-1.75, 1.75]) for (let i = 0; i <= 44; i++) { const [x, , z] = on(i / 44, s); m.box([0.07, 1.25, 0.07], [x, 0.62, z], { color: '#7e7468', rough: 0.6 }) }
  for (const s of [-1.75, 1.75]) for (const [y, f] of [[1.24, { color: '#8a5a3c', rough: 0.7 }], [0.85, CABLE], [0.5, CABLE]] as const) m.tube(Array.from({ length: 23 }, (_, i) => { const [x, , z] = on(i / 22, s); return [x, y, z] as P3 }), y > 1 ? 0.055 : 0.014, f, 5, 44)
  return { name: 'friendship-bridge', geometry: m.build(), at, turn: 0, walls: [], posts }
}

/** The smallest rectangle around an outline: its middle, its two half lengths, the longer one first, and how it is turned. */
function boxed(ring: P2[]) {
  let best = { area: Infinity, x: 0, z: 0, a: 0, b: 0, turn: 0 }
  ring.forEach(([x0, z0], i) => {
    const [x1, z1] = ring[(i + 1) % ring.length], l = Math.hypot(x1 - x0, z1 - z0)
    if (l < 0.5) return
    const cx = (x1 - x0) / l, cz = (z1 - z0) / l, u = ring.map(([x, z]) => x * cx + z * cz), v = ring.map(([x, z]) => z * cx - x * cz)
    const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)], area = (u1 - u0) * (v1 - v0), mu = (u0 + u1) / 2, mv = (v0 + v1) / 2
    if (area < best.area) best = { area, x: mu * cx - mv * cz, z: mu * cz + mv * cx, a: (u1 - u0) / 2, b: (v1 - v0) / 2, turn: Math.atan2(cz, cx) }
  })
  return best.a >= best.b ? best : { ...best, a: best.b, b: best.a, turn: best.turn + Math.PI / 2 }
}
/** A hall on posts, open on all sides: dried palm leaves on timber, or sheet metal. */
function hall(ring: P2[], name: string, sheet = false): Piece {
  const { x, z, a, b, turn } = boxed(ring), m = new Model(), eave = sheet ? 5.2 : Math.min(3.1, 2.3 + b * 0.12), top = eave + b * (sheet ? 0.32 : 0.78), o = sheet ? 0.8 : 0.7, ridge = Math.max(0.4, a - b * (sheet ? 0.1 : 0.75)), posts: number[] = []
  m.box([a * 2, 0.24, b * 2], [0, 0.12, 0], sheet ? { color: '#b9b2a3', rough: 0.9 } : { color: '#8a6a47', rough: 0.85 })
  const section = (t: number, drop = 0): P3[] => { const w = lerp(a + o, ridge, t), d = lerp(b + o, 0.12, t), y = lerp(eave, top, t ** (sheet ? 1 : 0.92)) - drop; return [[w, y, -d], [-w, y, -d], [-w, y, d], [w, y, d]] }
  const layers = sheet ? 1 : Math.max(5, Math.round(b * 1.5))
  for (let i = 0; i < layers; i++) m.loft([section(i / layers, sheet ? 0 : 0.09), section((i + 1) / layers)], sheet ? SHEET : i % 2 ? THATCH2 : THATCH, { caps: false, smooth: false })
  m.loft([section(0.97, 0.05), section(0, 0.17)], sheet ? { color: '#767c7e', rough: 0.7 } : { color: '#574427', rough: 1 }, { caps: false, smooth: false }) // from below
  const c = Math.cos(turn), s = Math.sin(turn), nx = Math.max(1, Math.round((a * 2) / 4.4)), nz = Math.max(1, Math.round((b * 2) / 5))
  for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) {
    if (i % nx && k % nz) continue // around the edge only
    const px = lerp(-a + 0.25, a - 0.25, i / nx), pz = lerp(-b + 0.25, b - 0.25, k / nz)
    m.cylinder(0.09, 0.11, eave + 0.1, [px, eave / 2, pz], sheet ? STEEL : TIMBER, undefined, 7)
    posts.push(x + px * c - pz * s, z + px * s + pz * c, 0.12)
    if (i < nx && (i + k) % 2 === 0) m.ball(0.09, [px + a / nx, eave - 0.35, pz], BULB, undefined, 6)
  }
  const R = random(Math.round(Math.abs(x * 7 + z * 3)))
  for (let i = 0; i < Math.min(14, (a * b) / 9); i++) { // low tables and cushions
    const tx = (R() * 2 - 1) * (a - 1.4), tz = (R() * 2 - 1) * (b - 1.4), hue = ['#d9772b', '#2f8f8a', '#e6d9bd', '#c0453a'][Math.floor(R() * 4)]
    m.box([0.8, 0.06, 0.8], [tx, 0.62, tz], TIMBER).box([0.1, 0.4, 0.1], [tx, 0.42, tz], TIMBER)
    for (const k of [-1, 1]) m.ball(0.36, [tx + k * 0.95, 0.42, tz + (R() - 0.5) * 0.5], { color: hue, rough: 0.9 }, [1, 0.62, 1], 9)
  }
  return { name, geometry: m.build(), at: [x, z], turn: -turn, walls: [], posts }
}

/** Parasols of palm leaves with two loungers each, and a jetty with yachts. */
function parasols(): Piece {
  const m = new Model(), at: P2 = [-1500, 118], posts: number[] = []
  for (let row = 0; row < 2; row++) for (let i = 0; i < 13; i++) {
    const x = -54 + i * 9 + row * 4, z = -3 + row * 11 - Math.abs(i - 6) * 0.35
    m.cylinder(0.05, 0.06, 2.3, [x, 1.15, z], TIMBER, undefined, 7).cylinder(0.05, 1.55, 0.75, [x, 2.42, z], i % 3 ? THATCH : THATCH2, undefined, 12).cylinder(1.5, 1.66, 0.16, [x, 2.02, z], THATCH2, undefined, 12, true)
    posts.push(x + at[0], z + at[1], 0.12)
    for (const s of [-1, 1]) m.box([0.62, 0.08, 1.3], [x + s * 0.85, 0.36, z + 0.5], { color: '#f0ece0', rough: 0.8 }).box([0.62, 0.08, 0.75], [x + s * 0.85, 0.58, z - 0.43], { color: '#f0ece0', rough: 0.8 }, [0.62, 0, 0]).box([0.5, 0.3, 1.5], [x + s * 0.85, 0.18, z + 0.2], TIMBER)
  }
  return { name: 'parasols', geometry: m.build(), at, turn: 0, walls: [], posts }
}
function yacht(m: Model, x: number, z: number, turn: number, size: number, cat: boolean, tint: string) {
  const HULL: Finish = { color: '#f6f6f3', rough: 0.25 }, GLASS: Finish = { color: '#15212c', rough: 0.1, metal: 0.4 }
  m.inside(new Matrix4().makeRotationY(turn).setPosition(x, -0.35, z).scale(new Vector3(size, size, size)), () => {
    const hull = (cx: number, w: number, l: number, h: number) => m.loft([[-0.5, 1], [0.1, 1], [0.36, 0.72], [0.5, 0.06]].map(([t, k]) => [[cx + (w / 2) * k, h, t * -l], [cx - (w / 2) * k, h, t * -l], [cx - (w / 4) * k, -0.3, t * -l * 0.94], [cx + (w / 4) * k, -0.3, t * -l * 0.94]] as P3[]).reverse(), HULL, { smooth: false })
    if (cat) { hull(-2.4, 1.5, 12, 1.5); hull(2.4, 1.5, 12, 1.5); m.box([5.6, 0.3, 7.4], [0, 1.42, 1.2], HULL) } else { hull(0, 3.8, 12, 1.6); m.box([3.3, 0.1, 8], [0, 1.62, 1.6], { color: '#b58a58', rough: 0.6 }) }
    m.box([cat ? 4.6 : 2.5, 0.95, 4], [0, 2.05, 0.8], GLASS).box([cat ? 5 : 2.8, 0.14, 5], [0, 2.6, 1.1], HULL).box([cat ? 4.7 : 2.6, 0.3, 4.1], [0, 1.72, 0.8], HULL)
    if (cat) m.cylinder(0.07, 0.1, 15, [0, 10, -1.2], CABLE, undefined, 7).cylinder(0.09, 0.09, 5.4, [0, 3.6, 1.6], CABLE, [Math.PI / 2, 0, 0], 7).cylinder(0.2, 0.2, 5, [0, 3.85, 1.6], { color: tint, rough: 0.8 }, [Math.PI / 2, 0, 0], 8)
    else m.box([2, 0.5, 0.08], [0, 2.95, -0.9], GLASS).box([2.2, 0.08, 2.2], [0, 3.5, 1.3], { color: tint, rough: 0.7 })
    m.ball(0.1, [0, cat ? 17.5 : 3.7, cat ? -1.2 : 1.3], BULB, undefined, 6)
  })
}
function marina(): Piece {
  const m = new Model(), BOARD: Finish = { color: '#a08a6c', rough: 0.85 }, tints = ['#1f4f8a', '#c0453a', '#2f7d6d', '#e8e4d8', '#3a3f4a']
  for (const [k, x] of [0, 58].entries()) {
    m.box([2.6, 0.35, 66], [x, 0.05, 33], BOARD)
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      const z = 9 + i * 12.5
      m.box([10, 0.3, 1.1], [x + s * 6.2, 0.02, z - 5.4], BOARD).cylinder(0.16, 0.16, 3, [x + s * 11.4, 0.4, z - 5.4], { color: '#e9e6dc', rough: 0.7 }, undefined, 8)
      if ((i * 3 + k + (s > 0 ? 1 : 0)) % 5) yacht(m, x + s * 9, z + (i % 2 ? 0 : 0.6), s > 0 ? Math.PI / 2 : -Math.PI / 2, 0.72 + ((i * 7 + k * 3) % 5) * 0.07, (i + k) % 2 === 0, tints[(i * 2 + k + (s > 0 ? 1 : 0)) % 5])
      if (s > 0) m.box([0.12, 1, 0.12], [x + 1.1, 0.7, z], STEEL).ball(0.09, [x + 1.1, 1.25, z], BULB, undefined, 6)
    }
  }
  return { name: 'marina', geometry: m.build(), at: [-648, -124], turn: 0.28, walls: [] }
}

/** Speakers hung in a curve, each a little more bent towards the front rows. */
export function array(m: Model, x: number, top: number, z: number, count: number, turn: number) {
  m.inside(new Matrix4().makeRotationY(turn).setPosition(x, 0, z), () => {
    let y = top, d = 0, bend = -0.04
    for (let i = 0; i < count; i++) {
      m.box([1.15, 0.36, 0.62], [0, y, d], BLACK, [bend, 0, 0]).box([1.05, 0.3, 0.03], [0, y - Math.sin(bend) * 0.31, d - 0.32], GRILLE, [bend, 0, 0])
      y -= 0.38 * Math.cos(bend)
      d += 0.38 * Math.sin(-bend) * -1
      bend -= 0.055
    }
  })
}
export const sub = (m: Model, x: number, y: number, z: number, w = 1.25, h = 0.95) => m.box([w, h, 1.05], [x, y + h / 2, z], BLACK).box([w * 0.92, h * 0.86, 0.04], [x, y + h / 2, z - 0.53], GRILLE)
/** A table with two players and a mixer; the DJ stands behind it. */
export function decks(m: Model, y: number, z: number, front: Finish, wide = 3.4) {
  m.box([wide, 1.02, 0.85], [0, y + 0.51, z], front).box([wide + 0.1, 0.05, 0.95], [0, y + 1.04, z], BLACK)
  for (const x of [-0.95, -0.45, 0.45, 0.95]) m.box([0.4, 0.1, 0.46], [x, y + 1.12, z], { color: '#23252a', rough: 0.4 }).cylinder(0.14, 0.14, 0.03, [x, y + 1.18, z + 0.06], { color: '#3c4048', rough: 0.3, metal: 0.4 }, undefined, 16).box([0.2, 0.09, 0.02], [x, y + 1.2, z - 0.18], { color: '#5fd0ff', rough: 0.4, glow: 3 }, [-0.5, 0, 0])
  m.box([0.42, 0.12, 0.48], [0, y + 1.13, z], { color: '#2b2e34', rough: 0.35 })
  for (const s of [-1, 1]) m.box([0.5, 0.62, 0.45], [s * (wide / 2 - 0.05), y + 1.38, z + 0.25], BLACK)
}
export const venue = (v: Venue) => ({ at: [v.x, v.z] as P2, turn: -v.heading, walls: (list: number[][]) => list.flatMap(([a0, r0, a1, r1]) => [...from(v, a0, r0), ...from(v, a1, r1)]) })

/** The stage on the beach. -z is towards the crowd. Its screens and lamps are in render/stage.ts. */
function beachStage(): Piece {
  const m = new Model(), { at, turn, walls } = venue(beach)
  m.box([20, 1.2, 10], [0, 0.6, 5], DECK).box([20.1, 0.14, 0.1], [0, 1.13, -0.03], { color: '#2ad0c0', rough: 0.4, glow: 3 })
  for (let i = 0; i < 10; i++) m.box([1.94, 1, 0.04], [-9 + i * 2, 0.52, -0.03], { color: '#8a6a47', rough: 0.9 })
  for (const x of [-9.4, 9.4]) for (const z of [0.6, 9]) { truss(m, [x, 0, z], [x, 10.4, z], 0.5); m.box([1.1, 0.12, 1.1], [x, 0.06, z], STEEL) }
  for (const z of [0.6, 9]) truss(m, [-9.8, 9.6, z], [9.8, 9.6, z], 0.5)
  for (const x of [-9.4, 9.4, 0]) truss(m, [x, 9.6, 0.4], [x, 9.6, 9.2], 0.4)
  truss(m, [-9.4, 9.2, 4.6], [9.4, 9.2, 4.6], 0.4)
  m.loft([[[10.4, 10.3, -0.6], [-10.4, 10.3, -0.6], [-10.4, 10.42, -0.6], [10.4, 10.42, -0.6]], [[10.4, 11.3, 4.8], [-10.4, 11.3, 4.8], [-10.4, 11.42, 4.8], [10.4, 11.42, 4.8]], [[10.4, 10.1, 10.2], [-10.4, 10.1, 10.2], [-10.4, 10.22, 10.2], [10.4, 10.22, 10.2]]] as P3[][], { color: '#ded8c8', rough: 0.9 }, { smooth: false })
  m.box([12.4, 5.9, 0.3], [0, 4.9, 8.4], BLACK) // behind the screens
  for (const s of [-1, 1]) m.box([2.5, 5.9, 0.3], [s * 7.9, 4.9, 7.8], BLACK, [0, s * 0.3, 0])
  m.box([5.6, 0.7, 2.6], [0, 1.55, 4.1], DECK)
  decks(m, 1.9, 3.3, { color: '#17181c', rough: 0.6 })
  for (const s of [-1, 1]) {
    truss(m, [s * 12.6, 0, 0.4], [s * 12.6, 9.6, 0.4], 0.5)
    m.box([2.4, 0.12, 1.6], [s * 12.6, 0.06, 0.4], STEEL)
    array(m, s * 12.6, 9, -0.5, 9, s * 0.16)
    for (let i = 0; i < 3; i++) for (const y of [0, 0.96]) sub(m, s * (11.4 + i * 1.3), y, -0.7)
    for (const x of [3.1, 6.2]) m.box([0.9, 0.4, 0.7], [s * x, 1.4, 0.7], BLACK, [0.5, 0, 0]) // monitors
    // Lamps on poles around the dance floor, with bulbs on the wires between them.
    for (let i = 0; i < 5; i++) {
      const z = -3 - i * 7, x = s * 16, sag = (t: number): P3 => [x, 4.6 - 0.9 * Math.sin(Math.PI * t), z - 7 * t]
      m.cylinder(0.05, 0.07, 4.8, [x, 2.4, z], TIMBER, undefined, 6)
      if (i === 4) continue
      m.tube([0, 0.25, 0.5, 0.75, 1].map(sag), 0.012, BLACK, 4, 8)
      for (let k = 1; k < 8; k++) { const [bx, by, bz] = sag(k / 8); m.ball(0.075, [bx, by - 0.08, bz], BULB, undefined, 6) }
    }
    for (let i = 0; i < 4; i++) m.box([0.03, 3.4, 0.03], [s * (14.6 + (i % 2) * 0.4), 1.7, -1 - i * 9.4], STEEL).box([0.02, 2.4, 0.7], [s * (14.6 + (i % 2) * 0.4), 2.2, -1.36 - i * 9.4], { color: ['#ff4f8b', '#2ad0c0', '#ffb52e', '#7a5cff'][i], rough: 0.8 })
  }
  for (let i = 0; i < 9; i++) { // a fence in front, for those who lean on it
    const x = -8.8 + i * 2.2
    m.box([2.14, 0.05, 0.05], [x, 1.1, -1.9], STEEL).box([2.14, 0.8, 0.03], [x, 0.6, -1.9], { color: '#33363c', rough: 0.6, metal: 0.3 }).box([0.06, 1.1, 0.5], [x - 1.05, 0.55, -1.7], STEEL)
  }
  // A bar of driftwood at the far end.
  m.inside(new Matrix4().makeRotationY(-0.35).setPosition(19.5, 0, -22), () => {
    m.box([6.4, 1.1, 0.7], [0, 0.55, 0], TIMBER).box([6.7, 0.07, 0.95], [0, 1.12, 0], { color: '#b08a5c', rough: 0.6 }).box([5.8, 0.05, 0.4], [0, 1.5, 2.2], TIMBER).box([5.8, 0.05, 0.4], [0, 2, 2.2], TIMBER).box([6, 2.4, 0.1], [0, 1.2, 2.45], TIMBER)
    for (let i = 0; i < 22; i++) m.cylinder(0.035, 0.04, 0.28, [-2.7 + (i % 11) * 0.54, i < 11 ? 1.68 : 2.18, 2.2], { color: ['#2f8f5a', '#c98a1a', '#8a2f1f', '#dfe8ea'][i % 4], rough: 0.15 }, undefined, 7)
    for (const x of [-3.3, 3.3]) for (const z of [-0.5, 2.6]) m.cylinder(0.07, 0.08, 3, [x, 1.5, z], TIMBER, undefined, 7)
    m.loft([[[4.1, 2.7, -1.3], [-4.1, 2.7, -1.3], [-4.1, 2.7, 3.4], [4.1, 2.7, 3.4]], [[2.2, 4.3, 0.95], [-2.2, 4.3, 0.95], [-2.2, 4.3, 1.15], [2.2, 4.3, 1.15]]] as P3[][], THATCH, { smooth: false })
    for (const x of [-2, 0, 2]) m.ball(0.12, [x, 2.45, 0], BULB, undefined, 7)
  })
  const bar = from(beach, 22, 19.5), c = Math.cos(beach.heading - 0.0), s = Math.sin(beach.heading)
  return {
    name: 'beach-stage', geometry: m.build(), at, turn,
    walls: [...walls([[1.95, -9.9, 1.95, 9.9], [1.95, 9.9, 1.3, 15.2], [1.3, 15.2, -10, 15.2], [-10, 15.2, -10, -15.2], [-10, -15.2, 1.3, -15.2], [1.3, -15.2, 1.95, -9.9]]), bar[0] - c * 3 - s * 1, bar[1] - s * 3 + c * 1, bar[0] + c * 3 + s * 1, bar[1] + s * 3 - c * 1],
  }
}

/** A shipping container with ribbed sides, 12.2 metres long along x, standing on `y`. */
function container(m: Model, x: number, y: number, z: number, turn: number, color: string) {
  const f: Finish = { color, rough: 0.6, metal: 0.15 }, k = new Vector3(...[1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) * 0.72) as P3), dark: Finish = { color: `#${[k.x, k.y, k.z].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`, rough: 0.7 }
  m.inside(new Matrix4().makeRotationY(turn).setPosition(x, y, z), () => {
    m.box([12.1, 2.5, 2.36], [0, 1.3, 0], dark).box([12.19, 0.16, 2.44], [0, 0.1, 0], f).box([12.19, 0.12, 2.44], [0, 2.54, 0], f)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 26; i++) m.box([0.25, 2.3, 0.05], [-5.75 + i * 0.46, 1.3, s * 1.19], f)
      for (const e of [-1, 1]) m.box([0.16, 2.6, 0.16], [e * 6.02, 1.3, s * 1.14], f)
    }
    for (const w of [-0.75, -0.3, 0.3, 0.75]) m.cylinder(0.02, 0.02, 2.3, [6.12, 1.3, w], STEEL, undefined, 5)
  })
}
/** The shed: corrugated walls around a concrete floor, with the decks at the far end. Outside, a yard of containers. */
function shed(): Piece {
  const { wide, deep, high, gate } = SHED, m = new Model(), { at, turn, walls } = venue(yard), w = wide / 2, WALL: Finish = { color: '#4c5358', rough: 0.75, metal: 0.25 }, RIB: Finish = { color: '#5d656a', rough: 0.7, metal: 0.25 }, RUST: Finish = { color: '#6e4634', rough: 0.9 }
  m.box([wide, 0.12, deep], [0, 0.075, -deep / 2], { color: '#6f6d68', rough: 0.95 })
  const wall = (cx: number, cz: number, length: number, along: boolean, y0 = 0, y1 = high) => {
    const size = (l: number, t: number): P3 => (along ? [l, y1 - y0, t] : [t, y1 - y0, l]), y = (y0 + y1) / 2
    m.box(size(length, 0.12), [cx, y, cz], WALL)
    for (let i = 0; i < length / 0.7; i++) { const d = (i + 0.5) * 0.7 - length / 2; m.box(size(0.28, 0.2), along ? [cx + d, y, cz] : [cx, y, cz + d], i % 9 === 4 ? RUST : RIB) }
  }
  wall(0, 0, wide, true)
  for (const s of [-1, 1]) { wall(s * w, -deep / 2, deep, false); wall(s * (w + gate / 2) / 2, -deep, w - gate / 2, true) }
  wall(0, -deep, gate, true, 4.6)
  const roof = (y: number, f: Finish) => m.loft([[[w + 0.5, y, 0.4], [w + 0.5, y, -deep - 0.8], [w + 0.5, y + 0.08, -deep - 0.8], [w + 0.5, y + 0.08, 0.4]], [[0, y + 2.6, 0.4], [0, y + 2.6, -deep - 0.8], [0, y + 2.68, -deep - 0.8], [0, y + 2.68, 0.4]], [[-w - 0.5, y, 0.4], [-w - 0.5, y, -deep - 0.8], [-w - 0.5, y + 0.08, -deep - 0.8], [-w - 0.5, y + 0.08, 0.4]]] as P3[][], f, { smooth: false })
  roof(high, { color: '#5a4a42', rough: 0.85 })
  for (const z of [0, -deep]) m.loft([[[-w, high, z - 0.05], [w, high, z - 0.05], [0, high + 2.55, z - 0.05]], [[-w, high, z + 0.05], [w, high, z + 0.05], [0, high + 2.55, z + 0.05]]] as P3[][], WALL, { smooth: false })
  for (let i = 1; i < 5; i++) { // frames, with a beam for lamps
    const z = (-deep * i) / 5
    truss(m, [-w + 0.2, 6.6, z], [w - 0.2, 6.6, z], 0.4)
    for (const s of [-1, 1]) m.box([0.24, high, 0.3], [s * (w - 0.22), high / 2, z], RUST)
  }
  // Two oil drums and a board, on pallets; a wall of black boxes on either side.
  m.box([7, 0.3, 4], [0, 0.27, -2.6], { color: '#7a5a3a', rough: 0.95 }).box([3.6, 0.08, 0.9], [0, 1.4, -4], BLACK)
  for (const x of [-1.2, 1.2]) m.cylinder(0.3, 0.3, 0.92, [x, 0.88, -4], { color: '#8a2a22', rough: 0.6, metal: 0.3 }, undefined, 14)
  for (const x of [-0.85, 0, 0.85]) m.box([0.44, 0.11, 0.5], [x, 1.5, -4], { color: '#202227', rough: 0.4 }).cylinder(0.14, 0.14, 0.03, [x, 1.57, -3.95], { color: '#3c4048', rough: 0.3, metal: 0.4 }, undefined, 14)
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) sub(m, s * (5.2 + i * 1.32), 0.14 + k * 0.97, -3.2)
  for (const s of [-1, 1]) sub(m, s * 11.8, 0.14, -deep + 6, 1.1, 1.8)
  m.box([4.4, 0.95, 0.8], [-9.6, 0.6, -deep + 11], { color: '#5b4632', rough: 0.9 }) // the bar
  for (let i = 0; i < 8; i++) m.box([0.42, 0.3, 0.32], [-11.6 + (i % 4) * 0.5, 0.3 + Math.floor(i / 4) * 0.31, -deep + 12.3], { color: i % 3 ? '#b3202a' : '#2458a8', rough: 0.6 })
  // The yard.
  const C = ['#d9a51c', '#8a2a22', '#1f4f7a', '#2f6b4a', '#b8b3a6', '#a4501c'], stacks: [number, number, number, number][] = [[-17.5, -8, Math.PI / 2, 2], [-17.5, -21, Math.PI / 2, 3], [-17.5, -34, Math.PI / 2, 1], [17.5, -8, Math.PI / 2, 1], [17.5, -21, Math.PI / 2, 2], [17.5, -34, Math.PI / 2, 2], [-12.5, -deep - 13, 0.12, 1], [13, -deep - 11, Math.PI / 2 - 0.1, 2], [0, 3.6, 0, 2]], blocks: number[][] = []
  stacks.forEach(([x, z, r, n], i) => {
    for (let k = 0; k < n; k++) container(m, x + (k % 2) * 0.15, k * 2.6, z, r, i === 6 ? C[0] : C[(i * 2 + k * 3 + 1) % 6])
    const cx = Math.cos(r) * 6.1, cz = -Math.sin(r) * 6.1, dx = Math.sin(r) * 1.22, dz = Math.cos(r) * 1.22, corner = [[cx + dx, cz + dz], [cx - dx, cz - dz], [-cx - dx, -cz - dz], [-cx + dx, -cz + dz]].map(([a, b]) => [-(z + b), x + a])
    corner.forEach((c, k) => blocks.push([...c, ...corner[(k + 1) % 4]]))
  })
  m.cylinder(0.3, 0.3, 0.9, [5.6, 0.57, -deep - 5], { color: '#3a2a22', rough: 0.9 }, undefined, 12).cylinder(0.24, 0.24, 0.04, [5.6, 1.0, -deep - 5], { color: '#ff7a1c', rough: 0.9, glow: 1 }, undefined, 12) // something burns in a drum
  for (const s of [-1, 1]) m.box([0.1, 4.4, 0.1], [s * (gate / 2 + 0.1), 2.3, -deep - 0.2], { color: '#ff1c1c', rough: 0.4, glow: 2 })
  m.box([gate + 0.3, 0.1, 0.1], [0, 4.52, -deep - 0.2], { color: '#ff1c1c', rough: 0.4, glow: 2 })
  m.box([2.6, 1.6, 1.2], [15.2, 0.9, 0], { color: '#3a5a34', rough: 0.7 }) // the generator
  return {
    name: 'shed', geometry: m.build(), at, turn,
    walls: walls([[0, -w, 0, w], [0, w, deep, w], [deep, w, deep, gate / 2], [deep, -gate / 2, deep, -w], [deep, -w, 0, -w], [4.6, -9.2, 4.6, 9.2], [4.6, 9.2, 0, 9.2], [4.6, -9.2, 0, -9.2], [deep - 10.6, -w, deep - 10.6, -7.4], [deep - 10.6, -7.4, deep - 11.4, -7.4], [deep - 11.4, -7.4, deep - 11.4, -w], ...blocks]),
    posts: [...from(yard, deep + 5, 5.6), 0.34],
  }
}

/** Everything there is to put up. */
export function* portCity({ beach_club: club, beach_bars: bars }: Record<string, Hero>): Generator<Piece> {
  yield friendshipBridge()
  yield marina()
  yield parasols()
  yield beachStage()
  yield shed()
  for (const { parts } of [club, bars]) for (const [id, pieces] of Object.entries(parts)) for (const { ring } of pieces) yield hall(ring as P2[], `beach-${id}`, id === 'roof')
}
