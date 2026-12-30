/** People at the bus halts: they wait, get on when a bus opens its doors, and others get off. */
import { TURN, type SceneData } from '../street/scene'
import type { Traffic } from '../street/Traffic'
import type { Folk, Person } from './Folk'
import { along, distance, type Point } from './Roads'

const NEAR = 135 // metres from the player within which people wait
const DOORS = { front: 2.1, back: -3.6, side: -1.72 } // from the middle of a bus, where one stands in front of them
interface Halt extends Point { heading: number; roomy: boolean; served: boolean; luck: number; crowd: Person[]; bus: { id: number; time: number; off: number; more: number } | null }

export class Halts {
  readonly list: Halt[]
  /** How many got on and off, for tests. */
  readonly count = { on: 0, off: 0 }
  constructor({ stops }: SceneData, private readonly folk: Folk, private readonly traffic: Traffic) {
    const { served } = traffic
    this.list = Array.from({ length: stops.length / 4 }, (_, i) => {
      const [x, z, t, roomy] = stops.slice(i * 4, i * 4 + 4)
      return { x: x / 10, z: z / 10, heading: t * TURN, roomy: !!roomy, luck: Math.abs(Math.imul(x * 31 + z, 0x9e3779b1)) >>> 9, served: served.has(i), crowd: [], bus: null }
    })
  }
  clear() {
    for (const h of this.list) { h.crowd = []; h.bus = null }
  }
  /** Under the roof of a shelter, or behind the pole. */
  private place(h: Halt, n: number) {
    const [u, back] = h.roomy ? [[-1.5, 0.05], [0.95, 0.1], [-0.35, -0.15], [1.45, -0.45], [-0.95, -0.5]][n] : [[-0.75, 0.35], [0.8, 0.55], [-1.6, 0.6], [1.7, 0.3], [0.05, 0.95]][n]
    return along(h, h.heading, -back, u)
  }

  /** Once a second. */
  tend(player: Point, seen: (p: Point) => boolean, fresh: boolean) {
    const { folk } = this, here = new Set(folk.others)
    for (const h of this.list) {
      const far = distance(h, player)
      if (far > NEAR + 25) {
        for (const who of h.crowd) folk.remove(who)
        h.crowd = []
        h.bus = null
        continue
      }
      h.crowd = h.crowd.filter((who) => here.has(who))
      if (far > NEAR || !h.served || h.bus || h.crowd.length >= 2 + (h.luck % 4) || (!fresh && seen(h))) continue
      const n = [0, 1, 2, 3, 4].find((k) => { const p = this.place(h, k); return folk.valid(p) && h.crowd.every((who) => distance(who.post ?? who, p) > 0.45) })
      if (n === undefined) continue
      const at = this.place(h, n), heading = h.heading + (folk.dice() - 0.5) * 1.6, as = 60000 + Math.floor(folk.dice() * 9000), who = folk.add({ ...at, heading }, 'street', 'post', as)
      who.post = { ...at, heading, bus: true }
      h.crowd.push(who)
    }
  }

  update(dt: number, player: Point) {
    const { calling } = this.traffic
    for (const h of this.list) {
      if (h.bus && !calling.some((c) => c.id === h.bus!.id)) { // gone, and some may have missed it
        for (const who of h.crowd) if (who.mood === 'go') this.folk.set(who, 'post')
        h.bus = null
      }
    }
    for (const bus of calling) {
      const h = this.list[bus.stop], { folk } = this
      if (distance(h, player) > NEAR) continue
      const b = (h.bus ??= { id: bus.id, time: 0, off: 1 + Math.floor(folk.dice() * 3), more: 0.7 })
      b.time += dt
      const [front, back] = [DOORS.front, DOORS.back].map((d) => along(bus, bus.heading, d, DOORS.side))
      if (b.off && b.time > b.more) {
        b.off--
        b.more += 0.9
        if (folk.alight({ ...back, y: bus.y })) this.count.off++
      }
      h.crowd.forEach((who, i) => {
        if ((who.mood === 'post' || (who.mood === 'chat' && who.beside)) && b.time > 0.5 + i * 0.6 && bus.left > 1.2) {
          folk.set(who, 'go')
          who.goal = distance(who, front) < distance(who, back) + 1.5 ? front : back
        }
      })
      h.crowd = h.crowd.filter((who) => {
        if (who.mood !== 'go' || distance(who, who.goal!) > 0.75) return true
        folk.remove(who)
        this.count.on++
        return false
      })
    }
  }
}
