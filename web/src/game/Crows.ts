/** Crows, in flocks: they peck about on the ground, sit on lamp posts and get up all at once when somebody comes near. */
import type { Animals } from '../render/Animals'
import { TURN, type SceneData } from '../street/scene'
import type { Fields } from '../world/surfaces'
import type { Folk } from './Folk'
import { along, angle, bearing, distance, type Point } from './Roads'

interface Perch extends Point { y: number; high: boolean }
interface Crow extends Perch {
  heading: number
  /** Where it flies from and to, how far through that it is, how long it takes and how high it goes. */
  from: Perch; to: Perch; way: number; time: number; arc: number; bend: number
  /** Seconds until it leaves with the others. */
  wait: number
  beat: number; peck: number; next: number; hop: number
}
interface Flock extends Point { birds: Crow[]; calm: number }
const EACH = 7, AWAY = 6.5 // metres somebody on foot may come near

export class Crows {
  readonly flocks: Flock[] = []
  private readonly lamps: Perch[]
  private caw = 3
  onCaw: (at: Point) => void = () => {}
  constructor({ lamps }: SceneData, private readonly folk: Folk, private readonly fields: Fields, private readonly most: number) {
    this.lamps = Array.from({ length: lamps.length / 4 }, (_, i) => {
      const [x, z, t, rise] = lamps.slice(i * 4, i * 4 + 4)
      return { ...along({ x: x / 10, z: z / 10 }, t * TURN, 1.95 + (i % 3) * 0.2), y: rise / 100 + 9.02, high: true }
    })
  }
  clear() { this.flocks.length = 0 }
  private ground(at: Point, reach: number): Perch | undefined {
    for (let i = 0; i < 8; i++) {
      const p = along(at, this.folk.dice() * 6.283, reach * Math.sqrt(this.folk.dice()))
      if (this.folk.valid(p)) return { ...p, y: this.fields.rise(p.x, p.z) + this.fields.height(p.x, p.z), high: false }
    }
  }
  private lamp(at: Point, reach: number) {
    const near = this.lamps.filter((l) => distance(l, at) < reach)
    return near[Math.floor(this.folk.dice() * near.length)]
  }

  tend(player: Point, seen: (p: Point) => boolean, fresh: boolean) {
    const { flocks, folk } = this
    for (let i = flocks.length - 1; i >= 0; i--) if (distance(flocks[i], player) > 190) flocks.splice(i, 1)
    for (let tries = 0; flocks.length < this.most && tries < 20; tries++) {
      const spot = folk.pavement(player)
      if (!spot || distance(spot.p, player) < 14 || distance(spot.p, player) > 125 || (!fresh && seen(spot.p)) || flocks.some((f) => distance(f, spot.p) < 30)) continue
      const birds: Crow[] = []
      for (let i = 0; i < EACH; i++) {
        const p = i < 2 ? this.lamp(spot.p, 45) : this.ground(spot.p, 3.2)
        if (p) birds.push({ ...p, heading: folk.dice() * 6.283, from: p, to: p, way: 1, time: 1, arc: 0, bend: 0, wait: 0, beat: i * 1.3, peck: 0, next: folk.dice() * 4, hop: 0 })
      }
      if (birds.length > 3) flocks.push({ ...spot.p, birds, calm: 5 })
    }
  }

  private fly(b: Crow, to: Perch, wait: number) {
    const far = distance(b, to)
    Object.assign(b, { from: { x: b.x, y: b.y, z: b.z, high: b.high }, to, way: 0, wait, time: 1.1 + far / 8.5, arc: Math.min(9, 1.6 + far * 0.16), bend: (this.folk.dice() - 0.5) * far * 0.6, high: to.high })
  }
  /** Off to somewhere else, all of them. */
  private rouse(f: Flock, from: Point) {
    f.calm = 5
    const h = bearing(from, f) + (this.folk.dice() - 0.5) * 1.8, goal = along(f, h, 24 + this.folk.dice() * 40), land = this.ground(goal, 9)
    for (const b of f.birds) {
      const to = (this.folk.dice() < 0.4 ? this.lamp(goal, 40) : undefined) ?? (land && this.ground(land, 3.2)) ?? this.lamp(goal, 90)
      if (to) this.fly(b, to, distance(b, from) * 0.035 + this.folk.dice() * 0.25)
    }
    Object.assign(f, land ? { x: land.x, z: land.z } : goal)
    this.onCaw(f.birds[0] ?? from)
  }
  scare(at: Point, reach: number) { for (const f of this.flocks) if (distance(f, at) < reach) this.rouse(f, at) }

  update(dt: number, player: Point, movers: Point[], quiet: boolean, animals: Animals) {
    if ((this.caw -= dt) < 0) {
      this.caw = quiet ? 40 : 5 + this.folk.dice() * 11
      const f = this.flocks.filter((o) => distance(o, player) < 70)[0]
      if (f && !quiet) this.onCaw(f.birds[Math.floor(this.folk.dice() * f.birds.length)])
    }
    for (const f of this.flocks) {
      f.calm -= dt
      if (f.calm < 0) for (const m of movers) if (distance(f, m) < AWAY + 1.5 && f.birds.some((b) => !b.high && b.way >= 1 && distance(b, m) < AWAY)) { this.rouse(f, m); break }
      for (const b of f.birds) {
        const was = { x: b.x, z: b.z }
        let flap: number | null = null, pitch = 0, roll = 0
        if (b.way < 1 && (b.wait -= dt) < 0) {
          b.way = Math.min(1, b.way + dt / b.time)
          const t = b.way, u = t * t * (3 - 2 * t), h = bearing(b.from, b.to), side = Math.sin(t * Math.PI) * b.bend, climbs = Math.sin(Math.min(1, t * 1.15) * Math.PI) * b.arc
          b.x = b.from.x + (b.to.x - b.from.x) * u + Math.cos(h) * side
          b.z = b.from.z + (b.to.z - b.from.z) * u + Math.sin(h) * side
          const y = b.from.y + (b.to.y - b.from.y) * u + Math.max(0, climbs), lift = (y - b.y) / Math.max(dt, 1e-3), pace = Math.hypot(b.x - was.x, b.z - was.z) / Math.max(dt, 1e-3)
          b.y = y
          if (pace > 0.3) { const h = Math.atan2(b.x - was.x, was.z - b.z), turn = angle(h, b.heading); b.heading += turn * Math.min(1, dt * 9); roll = Math.max(-0.7, Math.min(0.7, -turn * 1.5)) }
          pitch = Math.max(-0.5, Math.min(0.8, Math.atan2(lift, Math.max(2, pace))))
          const works = t < 0.35 || t > 0.85 ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(b.beat * 0.14)) // now and then it only glides
          b.beat += dt * (t < 0.2 || t > 0.88 ? 34 : 24)
          flap = 0.12 + Math.sin(b.beat) * 0.85 * works
          b.peck = 0
        } else if ((b.next -= dt) < 0) {
          b.next = 0.5 + this.folk.dice() * 3.4
          b.hop = !b.high && this.folk.dice() < 0.45 ? 0.3 : 0
          b.peck = b.hop || b.high ? 0 : 0.7
          b.heading += (this.folk.dice() - 0.5) * (b.high ? 1.4 : 2.4)
        }
        b.peck = Math.max(0, b.peck - dt)
        let up = 0
        if (b.hop > 0) {
          b.hop -= dt
          up = Math.sin((1 - Math.max(0, b.hop) / 0.3) * Math.PI) * 0.07
          const p = along(b, b.heading, dt * 0.9)
          if (this.folk.valid(p)) Object.assign(b, p)
        }
        if (distance(b, player) < 220) animals.crow({ x: b.x, y: b.y + up, z: b.z, heading: b.heading, pitch, roll, flap, peck: Math.abs(Math.sin((b.peck / 0.7) * Math.PI * 2)) })
      }
    }
  }
}
