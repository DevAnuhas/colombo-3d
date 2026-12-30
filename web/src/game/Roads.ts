import type { SceneData } from '../street/scene'

export interface Point {
  x: number
  z: number
}
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const angle = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
export const bearing = (a: Point, b: Point) => Math.atan2(b.x - a.x, a.z - b.z)
export const along = (p: Point, h: number, d: number, side = 0) => ({
  x: p.x + Math.sin(h) * d + Math.cos(h) * side,
  z: p.z - Math.cos(h) * d + Math.sin(h) * side,
})

/** Checkpoints of the race down Galle Road to Marine Drive. */
export const circuit = [
  [105, 484],
  [155, 622],
  [215, 803],
  [287, 1016],
  [357, 1217],
  [412, 1395],
  [479, 1601],
  [516, 1745],
  [441, 1769],
  [384, 1785],
  [406, 1902],
  [464, 2106],
  [518, 2305],
  [552, 2429],
].map(([x, z]) => ({ x, z }))

/** `y` is the height of a flyover. A link leads to the next node over so many metres of a road. */
interface Node extends Point {
  y: number
  links: { to: Node; length: number; road: number; wrong: boolean }[]
}
/** One state per node and the road that led there, as a turn depends on where one comes from. */
interface Step {
  node: Node
  road: number
  cost: number
  from: Step | null
}
export interface Segment {
  a: Point
  b: Point
  heading: number
  length: number
  half: number
}

/** Things by the square of the city they are in, so that nobody has to go through all of them. */
class Squares<T> {
  private readonly cells = new Map<number, T[]>()
  private static readonly SIDE = 100 // metres
  add(item: T, x0: number, z0: number, x1 = x0, z1 = z0) {
    const { SIDE } = Squares
    for (let i = Math.floor(Math.min(x0, x1) / SIDE); i * SIDE <= Math.max(x0, x1); i++) for (let j = Math.floor(Math.min(z0, z1) / SIDE); j * SIDE <= Math.max(z0, z1); j++) {
      const key = i * 10000 + j, list = this.cells.get(key)
      if (list) list.push(item)
      else this.cells.set(key, [item])
    }
  }
  /** Everything up to `reach` metres from a point, and some of what is a little farther. */
  around({ x, z }: Point, reach: number) {
    const { SIDE } = Squares, out = new Set<T>()
    for (let i = Math.floor((x - reach) / SIDE); i * SIDE <= x + reach; i++) for (let j = Math.floor((z - reach) / SIDE); j * SIDE <= z + reach; j++) for (const item of this.cells.get(i * 10000 + j) ?? []) out.add(item)
    return [...out]
  }
}

export class Roads {
  readonly segments: Segment[] = []
  private readonly lines = new Squares<Segment>()
  private readonly nodes = new Squares<Node>()
  private readonly banned: Set<string>
  constructor({ roads, raised, banned }: Pick<SceneData, 'roads' | 'raised' | 'banned'>) {
    this.banned = new Set(banned.map(String))
    const heights = new Map(raised.map(([road, ...cm]) => [road, cm]))
    const junctions = new Map<number, Node>()
    for (const [number, road] of roads.entries()) {
      const [start, end, oneWay, , width, ...pts] = road
      let prev: Node | undefined
      for (let i = 0; i < pts.length; i += 2) {
        const id = i === 0 ? start : i === pts.length - 2 ? end : undefined
        let node = id === undefined ? undefined : junctions.get(id)
        if (!node) {
          node = { x: pts[i] / 10, z: pts[i + 1] / 10, y: (heights.get(number)?.[i / 2] ?? 0) / 100, links: [] }
          this.nodes.add(node, node.x, node.z)
          if (id !== undefined) junctions.set(id, node)
        }
        if (prev) {
          const length = distance(prev, node),
            heading = bearing(prev, node)
          const line = { a: prev, b: node, heading, length, half: width / 20 }
          if (length > 5 && !heights.has(number)) { // on foot, and for police cars to come from
            this.segments.push(line)
            this.lines.add(line, prev.x, prev.z, node.x, node.z)
          }
          // Add intermediate nodes so navigation can join a long boulevard mid-block.
          let last = prev
          for (let j = 1; j <= Math.ceil(length / 20); j++) {
            const k = Math.ceil(length / 20)
            const next: Node = j === k ? node : { ...along(prev, heading, (j * length) / k), y: prev.y + ((node.y - prev.y) * j) / k, links: [] }
            if (next !== node) this.nodes.add(next, next.x, next.z)
            last.links.push({ to: next, length: length / k, road: number, wrong: false })
            next.links.push({ to: last, length: length / k, road: number, wrong: !!oneWay })
            last = next
          }
        }
        prev = node
      }
    }
  }

  /** Streets that come within `reach` metres of a point, and a few that do not quite. */
  around(p: Point, reach: number) { return this.lines.around(p, reach) }

  /** The edge of the nearest road, on the side where one drives, and which way that goes. */
  kerb(p: Point, inset = 1.5): Point & { heading: number } {
    let best = this.segments[0], at: Point = p, gap = Infinity
    for (let reach = 60; gap > reach - 20 && reach < 2e4; reach *= 2) for (const line of this.around(p, reach)) {
      const dot = (p.x - line.a.x) * Math.sin(line.heading) - (p.z - line.a.z) * Math.cos(line.heading), on = along(line.a, line.heading, Math.min(line.length, Math.max(0, dot))), d = distance(on, p) - line.half * 0.5
      if (d < gap) { gap = d; best = line; at = on }
    }
    return { ...along(at, best.heading, 0, -Math.max(0, best.half - inset)), heading: best.heading }
  }

  nearest(p: Point & { y?: number }) {
    let best!: Node,
      gap = Infinity
    for (let reach = 60; gap > reach * reach && reach < 2e4; reach *= 2) for (const node of this.nodes.around(p, reach)) {
      const d = (node.x - p.x) ** 2 + (node.z - p.z) ** 2 + ((node.y - (p.y ?? 0)) * 6) ** 2
      if (d < gap) {
        gap = d
        best = node
      }
    }
    return best
  }

  /**
   * A* on the same streets as traffic. It never leads the wrong way down a one-way street or through a turn that is not
   * allowed; only the police do that, when it is shorter. Replan after moving, never per frame.
   */
  route(p: Point & { y?: number }, goal: Point, lawless = false): Point[] {
    const start = this.nearest(p),
      end = this.nearest(goal)
    const best = new Map<Node, Map<number, number>>()
    const frontier = [{ step: { node: start, road: -1, cost: 0, from: null } as Step, f: distance(start, end) }]
    while (frontier.length) {
      const { step } = pop(frontier),
        { node, road, cost } = step
      if (node === end) {
        const path: Point[] = [goal]
        for (let s: Step | null = step; s; s = s.from) path.push({ x: s.node.x, z: s.node.z })
        return path.reverse()
      }
      if (cost > (best.get(node)?.get(road) ?? Infinity)) continue
      for (const link of node.links) {
        if (!lawless && (link.wrong || link.to === step.from?.node || (link.road !== road && this.forbidden(step, link.road)))) continue
        const next = cost + link.length * (link.wrong ? 1.4 : 1)
        let seen = best.get(link.to)
        if (!seen) best.set(link.to, (seen = new Map()))
        if (next >= (seen.get(link.road) ?? Infinity)) continue
        seen.set(link.road, next)
        push(frontier, { step: { node: link.to, road: link.road, cost: next, from: step }, f: next + distance(link.to, end) })
      }
    }
    return lawless ? [goal] : this.route(p, goal, true)
  }

  /** A turn into `road` that is banned after the last one or two roads driven. */
  private forbidden(step: Step, road: number) {
    let before: Step | null = step
    while (before && before.road === step.road) before = before.from
    return this.banned.has(`${step.road},${road}`) || this.banned.has(`${before?.road},${step.road},${road}`)
  }
}

/** A binary heap by `f`, smallest first. */
function push<T extends { f: number }>(heap: T[], item: T) {
  let i = heap.push(item) - 1
  while (i) {
    const up = (i - 1) >> 1
    if (heap[up].f <= item.f) break
    heap[i] = heap[up]
    i = up
  }
  heap[i] = item
}
function pop<T extends { f: number }>(heap: T[]) {
  const top = heap[0],
    item = heap.pop()!
  for (let i = 0; heap.length; ) {
    let k = 2 * i + 1
    if (k + 1 < heap.length && heap[k + 1].f < heap[k].f) k++
    if (k >= heap.length || heap[k].f >= item.f) {
      heap[i] = item
      break
    }
    heap[i] = heap[k]
    i = k
  }
  return top
}
