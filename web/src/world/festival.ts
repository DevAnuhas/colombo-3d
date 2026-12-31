/**
 * The festival on the lawn of Beach Park. Who comes in passes the gate and the ticket lanes, then the yard with a round bar in its
 * middle, and gets to the dance floor. That is the order of the festivals that are really held there; the looks are our own.
 */
import { Matrix4 } from 'three'
import { Model, type Finish } from './model'
import { array, decks, STEEL, sub, THATCH, truss, venue, type Piece } from './portCity'
import { from, lawn, PARK } from './venues'

type P3 = [number, number, number]
const BLACK: Finish = { color: '#121316', rough: 0.7 }, DECK: Finish = { color: '#1c1d21', rough: 0.85 }, STONE: Finish = { color: '#c9ccc6', rough: 0.9 }, TIMBER: Finish = { color: '#7a5636', rough: 0.8 }, BULB: Finish = { color: '#fff1cf', rough: 0.4, glow: 1 }
const CLOTH: Finish = { color: '#ecebe4', rough: 0.9 }, NET: Finish = { color: '#22352f', rough: 0.95 }, GREEN: Finish = { color: '#19c98a', rough: 0.4, glow: 3 }

/** The four pillars beside the screen, each with a seam that lights up: metres to the right, behind the edge of the stage, and high. */
export const PILLARS = [[-10.4, 6.6, 12.6], [-7.6, 8.6, 10.4], [7.6, 8.6, 10.4], [10.4, 6.6, 12.6]] as const

function stage(): Piece {
  const m = new Model(), { at, turn, walls } = venue(lawn), H = 14.2
  m.box([28, 1.5, 13], [0, 0.75, 6.5], DECK).box([28.1, 0.1, 0.1], [0, 1.44, -0.03], GREEN)
  for (let i = 0; i < 14; i++) m.box([1.94, 1.3, 0.04], [-13 + i * 2, 0.66, -0.03], { color: '#26282c', rough: 0.9 })
  for (const x of [-13.4, 13.4]) for (const z of [0.7, 12.2]) { truss(m, [x, 0, z], [x, H + 0.6, z], 0.6); m.box([1.4, 0.14, 1.4], [x, 0.07, z], STEEL) }
  for (const z of [0.7, 6.4, 12.2]) truss(m, [-13.8, H - 0.2, z], [13.8, H - 0.2, z], 0.6)
  for (const x of [-13.4, -6.7, 0, 6.7, 13.4]) truss(m, [x, H - 0.2, 0.7], [x, H - 0.2, 12.2], 0.5)
  truss(m, [-12.6, 11.8, 9.6], [12.6, 11.8, 9.6], 0.4)
  const roof = (z: number, y: number): P3[] => [[14.4, y, z], [-14.4, y, z], [-14.4, y + 0.12, z], [14.4, y + 0.12, z]]
  m.loft([roof(-0.6, H + 0.5), roof(6.5, H + 1.7), roof(13.4, H + 0.3)], { color: '#2a2d31', rough: 0.9 }, { smooth: false })
  m.box([12.5, 6.9, 0.35], [0, 7.1, 9.9], BLACK) // behind the screen, which is 12 metres wide
  for (const [x, z, high] of PILLARS) { // white stone with a slit
    const ring = (y: number, w: number): P3[] => [[x + w, y, z - w], [x - w, y, z - w], [x - w, y, z + w], [x + w, y, z + w]]
    m.loft([ring(1.5, 0.95), ring(high - 0.9, 0.62), ring(high, 0.05)].reverse(), STONE, { smooth: false }).box([2.5, 0.3, 2.5], [x, 1.62, z], STONE)
  }
  m.box([7, 0.8, 3], [0, 1.9, 4.9], DECK)
  decks(m, 2.3, 3.9, { color: '#17181c', rough: 0.6 }, 4.4)
  for (const s of [-1, 1]) {
    truss(m, [s * 16.6, 0, 0.6], [s * 16.6, 13.4, 0.6], 0.6)
    m.box([2.6, 0.14, 2], [s * 16.6, 0.07, 0.6], STEEL)
    array(m, s * 16.6, 12.6, -0.5, 13, s * 0.16)
    for (let i = 0; i < 9; i++) for (const y of [0, 0.96]) sub(m, s * (2.1 + i * 1.32), y * 0.92, -1, 1.25, 0.9)
    for (const x of [3.6, 7]) m.box([0.9, 0.4, 0.7], [s * x, 1.7, 0.8], BLACK, [0.5, 0, 0])
    // Two more towers half way, for those at the back.
    truss(m, [s * 17.5, 0, -33], [s * 17.5, 8.4, -33], 0.5)
    m.box([2, 0.12, 2], [s * 17.5, 0.06, -33], STEEL)
    array(m, s * 17.5, 7.8, -33.9, 6, s * 0.1)
  }
  for (let i = 0; i < 13; i++) {
    const x = -13.2 + i * 2.2
    m.box([2.14, 0.05, 0.05], [x, 1.1, -2.9], STEEL).box([2.14, 0.8, 0.03], [x, 0.6, -2.9], { color: '#33363c', rough: 0.6, metal: 0.3 }).box([0.06, 1.1, 0.5], [x - 1.05, 0.55, -2.7], STEEL)
  }
  return { name: 'festival-stage', geometry: m.build(), at, turn, walls: walls([[2.95, -14.4, 2.95, 14.4], [2.95, 14.4, 1.6, 18.2], [1.6, 18.2, -14, 18.2], [-14, 18.2, -14, -18.2], [-14, -18.2, 1.6, -18.2], [1.6, -18.2, 2.95, -14.4]]), posts: [-1, 1].flatMap((s) => [...from(lawn, 33, s * 17.5), 1.2]) }
}

/** Everything around the dance floor. `box` keeps people out of something: from and to, ahead and to the right. */
function grounds(): Piece {
  const m = new Model(), { at, turn, walls } = venue(lawn), { wide: W, back, yard, end, gate } = PARK, blocks: number[][] = [], posts: number[] = []
  const solid = (a0: number, r0: number, a1: number, r1: number) => blocks.push([a0, r0, a1, r0], [a1, r0, a1, r1], [a1, r1, a0, r1], [a0, r1, a0, r0])
  const post = (a: number, r: number, size: number) => posts.push(...from(lawn, a, r), size)
  const fence = (a0: number, r0: number, a1: number, r1: number) => {
    const l = Math.hypot(a1 - a0, r1 - r0), n = Math.round(l / 2.5), along = Math.abs(a1 - a0) > Math.abs(r1 - r0)
    m.box(along ? [0.04, 1.9, l] : [l, 1.9, 0.04], [(r0 + r1) / 2, 1.05, -(a0 + a1) / 2], NET)
    for (let i = 0; i <= n; i++) m.box([0.06, 2.1, 0.06], [r0 + ((r1 - r0) * i) / n, 1.05, -(a0 + ((a1 - a0) * i) / n)], STEEL)
    blocks.push([a0, r0, a1, r1])
  }
  fence(back, -W, end, -W)
  fence(back, W, end, W)
  fence(back, -W, back, W)
  for (const s of [-1, 1]) {
    fence(end, s * gate, end, s * W)
    fence(yard, s * 7, yard, s * W)
  }
  /** Four poles and a pointed roof. */
  const tent = (a: number, r: number, w: number, d: number, high: number, roof: Finish) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.cylinder(0.04, 0.05, high, [r + (x * w) / 2, high / 2, -a + (z * d) / 2], STEEL, undefined, 6)
    const ring = (y: number, k: number): P3[] => [[r + (w / 2 + 0.25) * k, y, -a - (d / 2 + 0.25) * k], [r - (w / 2 + 0.25) * k, y, -a - (d / 2 + 0.25) * k], [r - (w / 2 + 0.25) * k, y, -a + (d / 2 + 0.25) * k], [r + (w / 2 + 0.25) * k, y, -a + (d / 2 + 0.25) * k]]
    m.loft([ring(high - 0.35, 1), ring(high, 1), ring(high + Math.min(w, d) * 0.4, 0.03)], roof, { smooth: false }).ball(0.1, [r, high - 0.25, -a], BULB, undefined, 7)
  }
  /** Bulbs on a wire. */
  const wire = (a: P3, b: P3, n: number) => {
    const on = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 1.1 * Math.sin(Math.PI * t), a[2] + (b[2] - a[2]) * t]
    m.tube([0, 0.25, 0.5, 0.75, 1].map(on), 0.012, BLACK, 4, 8)
    for (let i = 1; i < n; i++) { const [x, y, z] = on(i / n); m.ball(0.075, [x, y - 0.08, z], BULB, undefined, 6) }
  }
  // Sound and light are run from a tent in the middle, with a barrier on three sides.
  tent(37, 0, 7.4, 4.6, 3.2, { color: '#2c3034', rough: 0.9 })
  m.box([7, 0.35, 4.4], [0, 0.2, -37], DECK).box([6, 0.95, 0.9], [0, 0.85, -35.6], BLACK).box([5.6, 0.12, 0.7], [0, 1.4, -35.6], { color: '#2b2e34', rough: 0.35 }, [0.14, 0, 0])
  for (const x of [-1.9, 0, 1.9]) m.box([0.95, 0.56, 0.05], [x, 1.78, -35.3], { color: '#3a7fb0', rough: 0.3, glow: 3 })
  solid(33.6, -4.6, 40, 4.6)
  for (const s of [-1, 1]) m.box([0.05, 1.1, 6.4], [s * 4.6, 0.55, -36.8], STEEL)
  m.box([9.2, 1.1, 0.05], [0, 0.55, -33.6], STEEL)
  // A lounge of timber behind it, under bulbs, and two decks that look at the stage from the sides.
  m.box([19, 1, 8.4], [0, 0.5, -47], TIMBER)
  for (const x of [-9.4, 9.4]) for (const z of [-43, -51]) m.cylinder(0.07, 0.08, 5, [x, 2.5, z], TIMBER, undefined, 7)
  for (const z of [-43, -45.7, -48.3, -51]) wire([-9.4, 4.9, z], [9.4, 4.9, z], 14)
  for (let i = 0; i < 5; i++) for (const z of [-44.6, -49.4]) m.box([2.3, 0.42, 0.85], [-7.4 + i * 3.7, 1.22, z], CLOTH).box([2.3, 0.45, 0.2], [-7.4 + i * 3.7, 1.55, z - 0.4], CLOTH).box([0.8, 0.35, 0.6], [-7.4 + i * 3.7, 1.18, z + 1.05], TIMBER)
  m.box([19, 0.06, 0.06], [0, 2, -42.8], STEEL)
  solid(42.7, -9.6, 51.3, 9.6)
  for (const s of [-1, 1]) {
    m.inside(new Matrix4().makeRotationY(s * 0.32).setPosition(s * 27.2, 0, -20), () => {
      m.box([7, 1.2, 12], [0, 0.6, 0], TIMBER).box([7.1, 0.08, 0.08], [0, 1.22, -6], GREEN)
      for (const y of [1.75, 2.25]) m.box([7, 0.05, 0.05], [0, y, -5.95], STEEL)
      for (const x of [-3.4, 0, 3.4]) m.box([0.05, 1.1, 0.05], [x, 1.75, -5.95], STEEL)
      for (let i = 0; i < 3; i++) m.box([1.8, 0.4, 0.8], [-2.2 + i * 2.2, 1.4, 4.6], CLOTH)
      m.cylinder(0.05, 0.05, 1.5, [2.6 * s, 0.75, 6.4], STEEL)
    })
    solid(12.8, s * 22.6, 27.4, s * 32)
    // Food and drink along both sides of the floor.
    for (let i = 0; i < 6; i++) {
      const a = 31.5 + i * 4.2, r = s * 30.6, tint = ['#e6e0d2', '#c0453a', '#e6e0d2', '#2f8f8a', '#e6e0d2', '#d9a22b'][i]
      tent(a, r, 3.4, 3.4, 2.7, { color: tint, rough: 0.9 })
      m.box([0.7, 1, 3], [r - s * 1.5, 0.5, -a], TIMBER).box([0.9, 0.06, 3.2], [r - s * 1.5, 1.03, -a], { color: '#b08a5c', rough: 0.6 })
    }
    solid(29.8, s * 28.4, 54.4, s * 33)
    // Poles and bulbs over the yard, and bars on its sides.
    for (const a of [63, 81, 99]) { m.cylinder(0.06, 0.08, 5.6, [s * 20, 2.8, -a], TIMBER, undefined, 7); post(a, s * 20, 0.14); wire([s * 20, 5.4, -a], [0, 6.2, -81], 16) }
    for (const a of [68, 78, 88]) {
      tent(a, s * 29, 5, 4, 2.9, a === 78 ? { color: '#c0453a', rough: 0.9 } : CLOTH)
      m.box([0.8, 1.05, 4.4], [s * 26.4, 0.52, -a], TIMBER).box([1, 0.07, 4.6], [s * 26.4, 1.08, -a], { color: '#b08a5c', rough: 0.6 }).box([0.4, 1.9, 3.6], [s * 31.2, 0.95, -a], { color: '#2d3a3a', rough: 0.7 })
      solid(a - 2.3, s * 25.9, a + 2.3, s * 31.6)
    }
  }
  // The round bar.
  for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; m.cylinder(0.08, 0.09, 3.1, [Math.cos(t) * 4.4, 1.55, -81 + Math.sin(t) * 4.4], TIMBER, undefined, 7).ball(0.11, [Math.cos(t + 0.39) * 4.5, 2.75, -81 + Math.sin(t + 0.39) * 4.5], BULB, undefined, 7) }
  m.cylinder(3.7, 3.7, 1.05, [0, 0.52, -81], TIMBER, undefined, 28).cylinder(3.95, 3.95, 0.07, [0, 1.09, -81], { color: '#b08a5c', rough: 0.6 }, undefined, 28).cylinder(1.1, 1.2, 2.4, [0, 1.2, -81], { color: '#2d3a3a', rough: 0.7 }, undefined, 14)
  for (let i = 0; i < 4; i++) m.cylinder(4.2 - i * 1.35, 5.5 - i * 1.35, 0.75, [0, 3.35 + i * 0.72, -81], THATCH, undefined, 24)
  for (let i = 0; i < 26; i++) { const t = (i / 26) * Math.PI * 2; m.cylinder(0.04, 0.045, 0.3, [Math.cos(t) * 1.05, 2.55, -81 + Math.sin(t) * 1.05], { color: ['#2f8f5a', '#c98a1a', '#8a2f1f', '#dfe8ea'][i % 4], rough: 0.15 }, undefined, 6) }
  for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2 + 0.13; m.cylinder(0.17, 0.17, 0.05, [Math.cos(t) * 4.7, 0.76, -81 + Math.sin(t) * 4.7], BLACK, undefined, 10).cylinder(0.03, 0.03, 0.74, [Math.cos(t) * 4.7, 0.37, -81 + Math.sin(t) * 4.7], STEEL, undefined, 5) }
  post(81, 0, 4)
  // First aid, and the cabins along the eastern fence.
  tent(63, 27, 4, 4, 2.6, { color: '#f4f4f2', rough: 0.9 })
  m.box([1.1, 0.34, 0.05], [27, 2.62, -65.2], { color: '#d42a2a', rough: 0.6, glow: 3 }).box([0.34, 1.1, 0.05], [27, 2.62, -65.2], { color: '#d42a2a', rough: 0.6, glow: 3 })
  solid(61, 25, 65, 29)
  for (let i = 0; i < 5; i++) m.box([1.15, 2.3, 1.15], [-33.6, 1.15, -92.6 - i * 1.5], { color: i % 2 ? '#2a6f97' : '#3a7fa8', rough: 0.6 }).box([0.03, 1.9, 0.8], [-33, 1.05, -92.6 - i * 1.5], { color: '#dfe6ea', rough: 0.6 })
  solid(91.6, -34.4, 99.4, -33)
  // The gate, and five lanes with a counter each.
  for (const s of [-1, 1]) { truss(m, [s * 5.4, 0, -end], [s * 5.4, 5.6, -end], 0.6); post(end, s * 5.4, 0.45) }
  truss(m, [-5.7, 5.4, -end], [5.7, 5.4, -end], 0.6)
  m.box([9.6, 1.5, 0.12], [0, 6.5, -end], BLACK).box([10, 0.08, 0.2], [0, 7.3, -end], GREEN).box([10, 0.08, 0.2], [0, 5.72, -end], GREEN)
  for (let i = 0; i < 6; i++) { const r = -7.5 + i * 3; m.box([0.06, 1.05, 5], [r, 0.55, -end - 6], STEEL); blocks.push([end + 3.5, r, end + 8.5, r]) }
  for (let i = 0; i < 5; i++) { const r = -6 + i * 3; m.box([0.9, 1.05, 0.7], [r - 0.8, 0.52, -end - 4.2], BLACK).box([0.7, 0.42, 0.04], [r - 0.8, 1.32, -end - 4.5], { color: '#19c98a', rough: 0.4, glow: 3 }); post(end + 4.2, r - 0.8, 0.5) }
  return { name: 'festival-grounds', geometry: m.build(), at, turn, walls: walls(blocks), posts }
}

export const festival = (): Piece[] => [stage(), grounds()]
