/** Street dogs: they sleep on the pavement, trot about, run from noise and go after passing tuk-tuks. Nobody can hurt them. */
import { Color } from 'three'
import type { Animals } from '../render/Animals'
import type { Collision } from '../ride/Collision'
import type { Fields } from '../world/surfaces'
import type { Folk } from './Folk'
import type { Motor } from './Motors'
import { along, angle, bearing, distance, type Point, type Segment } from './Roads'

type Mood = 'sleep' | 'sit' | 'sniff' | 'trot' | 'flee' | 'chase' | 'follow'
interface Dog extends Point {
  y: number; heading: number; speed: number; color: Color; size: number
  mood: Mood; time: number; lasts: number
  line: Segment; side: number; sign: number
  from: Point | null
  /** Until when it has had enough of chasing, and when it barks again. */
  bored: number; woof: number; bark: number
  /** Eased towards what the mood asks for. */
  sits: number; lies: number; nose: number; stride: number; wag: number
}
const COATS = ['#a8743f', '#c49255', '#7a4e2c', '#3a2d26', '#d8c4a0', '#8d8478', '#b5652c', '#e4dccb']
const KIND = 22 // seconds a dog comes along after it was patted

export class Strays {
  readonly pack: Dog[] = []
  private born = 0
  onBark: (at: Point, force: number) => void = () => {}
  constructor(private readonly folk: Folk, private readonly collision: Collision, private readonly fields: Fields, private readonly most: number) {}
  clear() {
    this.pack.length = 0
    this.born = 0
  }
  private set(d: Dog, mood: Mood, lasts: number) { Object.assign(d, { mood, lasts, time: 0 }) }
  private calm(d: Dog) {
    const r = this.folk.dice()
    if (r < 0.4) this.set(d, 'trot', 7 + r * 25)
    else if (r < 0.62) this.set(d, 'sniff', 3 + r * 4)
    else if (r < 0.8) this.set(d, 'sit', 6 + r * 10)
    else this.set(d, 'sleep', 25 + r * 30)
  }

  /** Once a second: enough of them about, none where anybody could see them turn up. */
  tend(player: Point, seen: (p: Point) => boolean, fresh: boolean) {
    const { folk, pack } = this
    for (let i = pack.length - 1; i >= 0; i--) if (distance(pack[i], player) > 170) pack.splice(i, 1)
    for (let tries = 0; pack.length < this.most && tries < 24; tries++) {
      const spot = folk.pavement(player)
      if (!spot || distance(spot.p, player) > 130 || !folk.valid(spot.p, 0.5) || (!fresh && seen(spot.p)) || pack.some((d) => distance(d, spot.p) < 9)) continue
      const n = this.born++, dog: Dog = {
        ...spot.p, y: 0, heading: spot.line.heading + (spot.sign < 0 ? Math.PI : 0) + (folk.dice() - 0.5), speed: 0, color: new Color(COATS[Math.floor(folk.dice() * COATS.length)]), size: 0.9 + folk.dice() * 0.24,
        mood: 'trot', time: 0, lasts: 9, line: spot.line, side: spot.side, sign: spot.sign, from: null, bored: 0, woof: 0, bark: 0, sits: 0, lies: 0, nose: 0, stride: n, wag: n * 1.7,
      }
      if (n % 5 < 2) { this.set(dog, 'sleep', 30 + folk.dice() * 40); dog.lies = 1 } else if (n % 5 === 2) this.set(dog, 'sit', 12)
      pack.push(dog)
      if (!fresh) return
    }
  }

  /** A bang, or a horn. */
  scare(at: Point, reach: number) {
    for (const d of this.pack) if (distance(d, at) < reach) { d.from = { x: at.x, z: at.z }; this.set(d, 'flee', 3 + this.folk.dice() * 3) }
  }
  near(p: Point & { heading: number }) {
    return this.pack.find((d) => d.mood !== 'flee' && d.mood !== 'chase' && distance(d, p) < 1.5 && Math.abs(angle(bearing(p, d), p.heading)) < 1.2)
  }
  pat(d: Dog) { this.set(d, 'follow', KIND) }

  private go(d: Dog, heading: number, speed: number, dt: number) {
    d.heading += angle(heading, d.heading) * Math.min(1, dt * (speed > 4 ? 8 : 5))
    d.speed += (speed - d.speed) * Math.min(1, dt * 5)
    const step = d.speed * dt
    for (const aside of [0, 0.7, -0.7, 1.5, -1.5]) {
      const p = along(d, d.heading + aside, step), hit = this.collision.bump(p.x, p.z, 0.24, d.y)
      if (hit && hit.depth > 0.02 && (this.collision.bump(d.x, d.z, 0.24, d.y)?.depth ?? 0) < hit.depth) continue
      if (this.fields.wet(p.x, p.z)) continue
      d.x = p.x
      d.z = p.z
      return true
    }
    d.speed = 0
    d.heading += dt * 4
    return false
  }

  /** `cars` could run them over, if they were not so quick. */
  update(dt: number, player: Point & { heading: number; speed: number; onFoot: boolean }, ride: Motor | null, cars: (Point & { heading: number; speed: number; y: number })[], animals: Animals) {
    for (const d of this.pack) {
      d.time += dt
      d.bored -= dt
      d.woof -= dt
      d.bark = Math.max(0, d.bark - dt * 5)
      const far = distance(d, player), over = d.time > d.lasts
      let want = 0, heading = d.heading
      // Out of the way of whatever comes, sideways and in good time.
      let dodges = false
      for (const c of cars) {
        if (Math.abs(c.speed) < 1.5 || Math.abs(c.y - d.y) > 2 || distance(c, d) > 16) continue
        const h = c.heading + (c.speed < 0 ? Math.PI : 0), dx = d.x - c.x, dz = d.z - c.z, ahead = dx * Math.sin(h) - dz * Math.cos(h), aside = dx * Math.cos(h) + dz * Math.sin(h)
        if (ahead < -1.5 || ahead > 2.5 + Math.abs(c.speed) * 0.8 || Math.abs(aside) > 1.7) continue
        heading = h + (aside > 0 ? Math.PI / 2 : -Math.PI / 2)
        dodges = true
        if (ahead < 2.4 && Math.abs(aside) < 1.35) Object.assign(d, along(d, heading, dt * 9)) // jumps
        break
      }
      if (dodges) {
        want = 5.5
        if (d.mood !== 'chase') { d.from = { x: player.x, z: player.z }; this.set(d, 'flee', 1.6) }
      } else switch (d.mood) {
        case 'sleep': case 'sit': case 'sniff':
          if (over || (d.mood === 'sleep' && far < 1.1)) this.calm(d)
          // Something with three wheels, and not too fast: that has to be told off.
          if (ride && d.bored < 0 && d.mood !== 'sleep' && far < 15 && ride.pace > 3 && ride.pace < 12 && ride.kind !== 'helicopter') { this.set(d, 'chase', 3.5 + (d.size * 100) % 3); d.bored = 26 }
          break
        case 'trot': {
          if (over) this.calm(d)
          if (ride && d.bored < 0 && far < 15 && ride.pace > 3 && ride.pace < 12 && ride.kind !== 'helicopter') { this.set(d, 'chase', 3.5 + (d.size * 100) % 3); d.bored = 26 }
          const { line } = d, run = (d.x - line.a.x) * Math.sin(line.heading) - (d.z - line.a.z) * Math.cos(line.heading)
          if (d.sign > 0 ? run > line.length - 1 : run < 1) d.sign *= -1
          heading = bearing(d, along(line.a, line.heading, run + d.sign * 2.5, d.side))
          want = 1.7
          break
        }
        case 'flee':
          if (over) this.set(d, 'trot', 8)
          heading = bearing(d.from ?? player, d) + Math.sin(d.stride * 0.15) * 0.4
          want = 6
          break
        case 'chase': {
          if (over || !ride || far > 26) { this.set(d, 'trot', 7); break }
          const side = (d.x - ride.x) * Math.cos(ride.heading) + (d.z - ride.z) * Math.sin(ride.heading) > 0 ? 1 : -1, to = along(ride, ride.heading, -ride.spec.span - 0.6, side * (ride.spec.radius + 1))
          heading = bearing(d, to)
          want = Math.min(8.5, distance(d, to) * 2 + ride.pace * 0.8)
          if (d.woof < 0) { d.woof = 0.55 + this.folk.dice() * 0.7; d.bark = 1; this.onBark(d, 1) }
          break
        }
        case 'follow':
          if (over || !player.onFoot || far > 14) { this.calm(d); break }
          heading = bearing(d, player)
          want = far > 1.7 ? Math.min(6, (far - 1.3) * 2.2) : 0
          break
      }
      if (want) this.go(d, heading, want, dt)
      else {
        d.speed *= Math.exp(-dt * 7)
        if (d.mood === 'follow') d.heading += angle(heading, d.heading) * Math.min(1, dt * 6)
      }
      if (d.woof < 0 && d.mood === 'sit' && this.folk.dice() < dt * 0.05) { d.woof = 3; d.bark = 1; this.onBark(d, 0.7) }
      d.y = this.fields.rise(d.x, d.z, d.y)
      const ease = Math.min(1, dt * 4), still = d.speed < 0.25 ? 1 : 0
      d.sits += ((d.mood === 'sit' || (d.mood === 'follow' && still) ? still : 0) - d.sits) * ease
      d.lies += ((d.mood === 'sleep' ? still : 0) - d.lies) * ease * 0.7
      d.nose += ((d.mood === 'sniff' ? 0.75 + 0.25 * Math.sin(d.time * 3) : 0) - d.nose) * ease
      d.stride += dt * (d.speed < 2.4 ? 3 + d.speed * 3.6 : 9 + d.speed * 1.1) * Math.min(1, d.speed)
      d.wag += dt * (d.mood === 'follow' ? 17 : d.mood === 'trot' ? 6 : 1.5)
      if (far < 150) animals.dog({ ...d, y: d.y + this.fields.height(d.x, d.z, d.y), look: d.mood === 'sit' ? Math.sin(d.time * 0.7 + d.size * 40) * 0.7 : 0 })
    }
  }
}
