/** Flying. It hovers when nobody touches anything, leans into where it goes, and comes to rest on the ground, on roofs and on decks. */
import { OVERHEAD } from '../ride/Collision'
import type { Controls } from '../ride/Vehicle'
import type { Car } from './Handling'
import { clamp, Motor } from './Motor'
import { along } from './Roads'

const CEILING = 430 // metres; the Lotus Tower is 350
const CLIMB = 14, SINK = 11, BACK = 14 // m/s
const LIFTS = 0.88 // share of full speed at which the rotor carries it
const AFLOAT = 2 // metres above the street it stays over water
const HARD = 7 // m/s; a landing harder than this does damage
const SOFT = 0.6 // of a knock against a building does damage, or one mistake would end every flight
const OVER = 1.2 // metres; it gets up onto what is lower than this
const ROTOR = 2.7, SWEEP = 4.4 // how high the blades turn, and how far they reach
/** Points of the body, ahead and to the right of its middle, and as many again under the blades. */
const body = [[2.4, 0], [0, 1.1], [0, -1.1], [-2.6, 0], [-5.7, 0]] as const
const blades = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4) * SWEEP - 0.25, Math.sin((i * Math.PI) / 4) * SWEEP] as const)
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)

export class Helicopter extends Motor {
  /** Metres per second upwards. */
  vy = 0
  /** Nose down and right side down, in radians. */
  pitch = 0
  roll = 0
  /** How fast the rotor turns, from 0 to 1, and how far it has. */
  rotor = 0
  angle = 0
  landed = true

  override get aloft() { return !this.landed }
  override get pace() { return Math.hypot(this.speed, this.slip, this.vy) }
  override get car(): Car { return { ...super.car, air: { pitch: this.pitch, roll: this.roll, rotor: this.rotor, angle: this.angle, landed: this.landed } } }
  /** Metres from the skids to whatever is below. */
  get clearance() { return Math.max(0, this.y - this.floor()) }

  override teleport(x: number, z: number, heading = this.heading, y = 0) {
    super.teleport(x, z, heading, y)
    this.vy = this.pitch = this.roll = 0
    this.y = y
    this.y = this.floor()
    this.landed = true
  }
  /** Another vehicle leaned on it. In the air it has its own way of getting round things. */
  override squeeze() {
    if (!this.landed) return
    super.squeeze()
    this.y = this.floor()
  }

  /** What the skids would come to rest on. */
  private floor() {
    let best = -Infinity
    for (const [ahead, aside] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1], [0, -1]]) {
      const { x, z } = along(this, this.heading, ahead, aside)
      best = Math.max(best, this.wet(x, z) ? (this.wreck || this.fuse < Infinity ? -2.4 : AFLOAT) : this.ground.rise(x, z, this.y) + this.ground.height(x, z, this.y))
    }
    return best
  }
  private wet(x: number, z: number) { return this.ground.wet(x, z) && !this.ground.rise(x, z, this.y) }

  /** Which way out of everything that is higher than it can pass, or null when nothing is in the way. */
  private trapped(): [nx: number, nz: number, end: number] | null {
    const { x, y, z, heading, ground } = this
    let nx = 0, nz = 0, end = 0, hits = 0
    for (const [points, over] of [[body, OVER], [blades, ROTOR]] as const) for (const [ahead, aside] of points) {
      const p = along(this, heading, ahead, aside), deck = ground.decks?.at(p.x, p.z) ?? 0
      if (ground.roofs.at(p.x, p.z) <= y + over && !(deck > OVERHEAD && y < deck - 0.9 && y + 3 > deck - 1)) continue
      const far = Math.hypot(ahead, aside)
      nx -= (p.x - x) / far
      nz -= (p.z - z) / far
      end += ahead / far
      hits++
    }
    if (!hits) return null
    let long = Math.hypot(nx, nz)
    if (long < 0.05) { nx = -this.vx; nz = -this.vz; long = Math.hypot(nx, nz) || 1 }
    return [nx / long, nz / long, Math.sign(end)]
  }

  /** Stop going into something, and feel it. */
  private knock(nx: number, nz: number, end: number) {
    const into = -(this.vx * nx + this.vz * nz)
    if (into <= 0) return
    const back = into * (into > 3 ? 1.35 : 1)
    this.go(this.vx + nx * back, this.vz + nz * back)
    if (into * SOFT > this.impact) { this.impact = into * SOFT; this.end = end }
    if (into > 1) this.collisions++
    this.lastHit = 'building'
  }

  override step(dt: number, input: Controls) {
    const { max } = this.spec, dead = this.wreck || this.fuse < Infinity, power = input.lift !== undefined && !dead, before = this.speed
    this.impact = 0
    this.braking = this.sliding = false
    this.rotor = Math.max(0, Math.min(1, this.rotor + (power ? 0.6 : dead ? -0.3 : -0.2) * dt))
    this.angle = (this.angle + this.rotor * 34 * dt) % (Math.PI * 200)
    const flies = power && this.rotor > LIFTS, { throttle, steer } = input, gap = this.y - this.floor()

    if (flies) {
      let lift = input.lift!
      if (!lift && throttle && gap < 3) lift = 0.4 // whoever only wants to go forward takes off as well
      const want = Math.min(lift > 0 ? CLIMB * lift : Math.max(SINK * lift, -1.5 - gap * 0.8), (CEILING - this.y) * 0.6) // it slows down by itself before it lands
      this.vy += (want - this.vy) * ease(2.6, dt)
    } else this.vy = Math.max(-34, this.vy - (dead ? 8.5 : 4) * dt)

    const from = { x: this.x, z: this.z, heading: this.heading }
    if (this.landed && this.vy <= 0) {
      this.spin = 0
      this.speed -= clamp(this.speed, 9 * dt)
      this.slip -= clamp(this.slip, 9 * dt)
    } else {
      const share = Math.min(1, Math.abs(this.speed) / max), turn = flies ? steer * (1.3 - 0.5 * share) : dead ? 2.4 : 0
      this.spin += (turn - this.spin) * ease(flies ? 4 : 0.8, dt)
      const { vx, vz } = this
      this.heading += this.spin * dt
      this.go(vx, vz) // it carries on the way it went, and only then follows its nose
      if (flies) {
        const want = throttle > 0 ? throttle * max : throttle * BACK
        this.speed += clamp((want - this.speed) * 0.7, throttle * this.speed < 0 || !throttle ? 11 : 10) * dt
        this.slip *= Math.exp(-1.5 * dt)
      }
    }
    this.x += this.vx * dt
    this.z += this.vz * dt

    let hit = this.trapped()
    if (hit) {
      this.knock(...hit)
      this.spin *= -0.3
      Object.assign(this, { heading: from.heading, x: from.x + this.vx * dt, z: from.z + this.vz * dt })
      if ((hit = this.trapped())) { // no way past: back out of it
        this.x = from.x + hit[0] * 2.5 * dt
        this.z = from.z + hit[1] * 2.5 * dt
      }
    }
    if (this.y < OVERHEAD) for (const ahead of [1.2, -1.2]) {
      const p = along(this, this.heading, ahead), low = this.collision.circle(p.x, p.z, 1.15, this.y)
      if (!low || low.what === 'water') continue
      this.x += low.nx * low.depth
      this.z += low.nz * low.depth
      this.knock(low.nx, low.nz, Math.sign(ahead))
    }
    const { bounds } = this, x = Math.min(bounds.x1, Math.max(bounds.x0, this.x)), z = Math.min(bounds.z1, Math.max(bounds.z0, this.z))
    if (x !== this.x || z !== this.z) { // the edge of the map turns it back softly
      this.go(x === this.x ? this.vx : 0, z === this.z ? this.vz : 0)
      this.x = x
      this.z = z
    }

    this.y += this.vy * dt
    const floor = this.floor(), below = floor - this.y
    this.landed = false
    if (below >= 0) {
      if (this.vy < -HARD) { this.impact = Math.max(this.impact, -this.vy); this.end = 0; this.collisions++ }
      if (this.fuse < Infinity && this.vy < -4) this.fuse = 0 // that was that
      this.y = below > 0.35 && this.vy > -2 ? this.y + 8 * dt : floor // up a step, not a jump
      this.vy = Math.max(0, this.vy)
      this.landed = this.vy < 0.3 && (floor !== AFLOAT || !this.wet(this.x, this.z))
    }

    const push = (this.speed - before) / dt, air = this.landed ? 0 : 1
    this.pitch += (air * (dead ? 0.22 : clamp((this.speed / max) * 0.2 + push * 0.018, 0.36)) - this.pitch) * ease(3.2, dt)
    this.roll += (air * clamp(this.spin * (0.12 + Math.abs(this.speed) * 0.011) - this.slip * 0.006, 0.6) - this.roll) * ease(3.4, dt)
  }
}
