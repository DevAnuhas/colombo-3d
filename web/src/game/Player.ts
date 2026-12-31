/** The player on foot: running, jumping, getting hurt and getting up again. */
import type { Act, Moves, snacks } from '../render/acting'
import { OVERHEAD, type Collision } from '../ride/Collision'
import type { Controls } from '../ride/Vehicle'
import type { Fields } from '../world/surfaces'
import { along, angle, bearing, type Point } from './Roads'

const JOG = 3.5, SPRINT = 6.4, AIMING = 2
const RISE = 0.9 // seconds to get up
export const CLIP = 12

export interface Input extends Controls { sprint: boolean; aim: boolean; fire: boolean }
export type Weapon = 'fists' | 'pistol'

export class Player {
  x = 0
  y = 0
  z = 0
  heading = 0
  speed = 0
  steer = 0
  braking = false
  /** How high off the ground. */
  air = 0
  hp = 100
  stamina = 100
  /** Seconds until back on their feet, 0 when standing. */
  down = 0
  weapon: Weapon = 'fists'
  clip = CLIP
  ammo = 36
  aiming = false
  /** Seconds left of holding the gun up after a shot from the hip. */
  raised = 0
  reloading = 0
  cooldown = 0
  /** From 1 to 0 while a fist flies. */
  punch = 0
  bag = false
  /** What they eat, and seconds left of it. */
  snack: { what: keyof typeof snacks; left: number } | null = null
  /** Seconds since something last hurt. */
  calm = 60
  private left = false
  private kick = 0
  private vy = 0
  /** How fast the last fall ended, in m/s, until somebody asks. */
  private fall = 0
  private vx = 0
  private vz = 0
  private back = true
  private fell = 0
  private pitch = 0
  private twist = 0
  private tired = false
  constructor(private collision: Collision, private ground: Fields, private bounds: { x0: number; x1: number; z0: number; z1: number }) {}

  place(x: number, z: number, heading = this.heading, y = 0) {
    Object.assign(this, { x, z, heading, y: this.ground.rise(x, z, y), speed: 0, air: 0, vy: 0, vx: 0, vz: 0, down: 0, punch: 0, reloading: 0, raised: 0, aiming: false, fall: 0 })
  }
  heal() {
    this.hp = this.stamina = 100
    this.calm = 60
  }
  get armed() { return this.weapon === 'pistol' }

  jump() {
    if (this.air || this.down || this.stamina < 6) return
    this.vy = 4.7
    this.air = 0.01
    this.stamina -= 6
  }
  /** Fall over, pushed away from `from`. */
  knock(from: Point, force: number, seconds = 1.5) {
    const h = bearing(from, this)
    this.back = Math.cos(angle(h, this.heading)) < 0
    this.vx = Math.sin(h) * force
    this.vz = -Math.cos(h) * force
    this.vy = Math.min(4, force * 0.35)
    this.air = Math.max(this.air, 0.02)
    this.fell = 0
    this.down = seconds + RISE
    this.aiming = false
  }

  /** What a fall just did. Jumping about does nothing. */
  landed() {
    const { fall } = this
    this.fall = 0
    return Math.max(0, fall - 9)
  }

  /** Every second counts, in a vehicle as well. */
  rest(dt: number) {
    this.calm += dt
    if (this.hp > 0 && this.hp < 50 && this.calm > 5) this.hp = Math.min(50, this.hp + dt * 5)
    this.cooldown -= dt
    this.raised -= dt
    if (this.snack && ((this.snack.left -= dt) < 0 || this.down > 0 || this.punch > 0 || this.aiming)) this.snack = null
    this.kick = Math.max(0, this.kick - dt * 7)
    if (this.reloading > 0 && (this.reloading -= dt) <= 0) {
      const more = Math.min(CLIP - this.clip, this.ammo)
      this.clip += more
      this.ammo -= more
    }
  }
  reload() {
    if (this.armed && this.reloading <= 0 && this.clip < CLIP && this.ammo > 0) this.reloading = 1.3
  }
  recoil() {
    this.kick = 1
    this.raised = Math.max(this.raised, 0.9)
  }
  swing() {
    this.punch = 1
    this.left = !this.left
  }

  step(dt: number, input: Input, yaw: number, pitch: number) {
    const { collision } = this, was = { x: this.x, z: this.z }
    if (this.down > 0) {
      this.down -= dt
      this.fell += dt
      this.speed = 0
      this.shift(this.vx * dt, this.vz * dt)
      const drag = Math.exp(-(this.air ? 0.4 : 5) * dt)
      this.vx *= drag
      this.vz *= drag
      if (this.down <= 0) this.down = this.vx = this.vz = 0
    } else {
      const moving = input.steer || input.throttle, h = yaw + Math.atan2(input.steer, input.throttle)
      this.aiming = this.armed && input.aim
      const up = this.aiming || this.raised > 0
      if (this.stamina <= 0) this.tired = true
      else if (this.stamina > 18) this.tired = false
      const sprints = !!moving && input.sprint && !up && !this.tired
      this.stamina = Math.max(0, Math.min(100, this.stamina + dt * (sprints ? -8 : moving ? 9 : 16)))
      const pace = moving ? (up ? AIMING : sprints ? SPRINT : JOG) * Math.min(1, Math.hypot(input.steer, input.throttle)) : 0
      if (up) {
        this.heading += angle(yaw, this.heading) * Math.min(1, dt * 16)
        this.speed = moving && input.throttle < 0 ? -pace : pace
      } else {
        if (moving) this.heading += angle(h, this.heading) * Math.min(1, dt * 12)
        this.speed += (pace - this.speed) * Math.min(1, dt * (pace > this.speed ? 7 : 12))
      }
      this.pitch = pitch
      this.twist = angle(yaw, this.heading)
      this.punch = Math.max(0, this.punch - dt * 2.9)
      if (moving) this.shift(Math.sin(h) * Math.abs(this.speed) * dt, -Math.cos(h) * Math.abs(this.speed) * dt)
      else if (!up && this.speed > 0.1) this.shift(Math.sin(this.heading) * this.speed * dt, -Math.cos(this.heading) * this.speed * dt)
    }
    for (let i = 0; i < 3; i++) {
      const hit = collision.bump(this.x, this.z, 0.315, this.y)
      if (!hit) break
      this.x += hit.nx * hit.depth
      this.z += hit.nz * hit.depth
    }
    this.x = Math.min(this.bounds.x1, Math.max(this.bounds.x0, this.x))
    this.z = Math.min(this.bounds.z1, Math.max(this.bounds.z0, this.z))
    const high = this.y + this.air
    if (high > OVERHEAD) { // up on the roofs the walls are what stands higher
      const { roofs } = this.ground, blocked = (x: number, z: number) => roofs.at(x, z) > high + 1.2
      if (blocked(this.x, this.z)) {
        if (!blocked(this.x, was.z)) this.z = was.z
        else if (!blocked(was.x, this.z)) this.x = was.x
        else Object.assign(this, was)
      }
    }
    const level = this.ground.rise(this.x, this.z, this.air > 1.5 ? high : this.y)
    if (this.y - level > 0.6) this.air += this.y - level // over the edge
    else if (level - this.y > 0.6) this.air = Math.max(0, this.air - (level - this.y))
    this.y = level
    this.vy -= dt * 11.5
    this.air = Math.max(0, this.air + this.vy * dt)
    if (this.air) return
    if (this.vy < -7) {
      this.fall = -this.vy
      this.escape()
    }
    this.vy = 0
  }
  /** Whoever comes down along a wall may end up behind it. */
  private escape() {
    const { ground, collision } = this, open = (x: number, z: number) => !ground.indoors(x, z) && !collision.circle(x, z, 0.35)
    if (this.y > OVERHEAD || open(this.x, this.z)) return
    for (let r = 0.5; r < 40; r += 0.5) for (let k = 0; k < 16; k++) {
      const at = along(this, (k * Math.PI) / 8, r)
      if (!open(at.x, at.z)) continue
      this.x = at.x
      this.z = at.z
      return
    }
  }
  /** Never through a wall, however hard the push. */
  private shift(dx: number, dz: number) {
    const share = this.y + this.air > OVERHEAD ? 1 : this.collision.clear(this.x, this.z, this.x + dx, this.z + dz)
    this.x += dx * (share < 1 ? share * 0.9 : 1)
    this.z += dz * (share < 1 ? share * 0.9 : 1)
  }

  /** Where the muzzle is while pointing at something `h, pitch` away. */
  muzzle(h: number, pitch: number) {
    const at = along(this, h, 0.75 * Math.cos(pitch), 0.12)
    return { x: at.x, y: this.y + this.ground.height(this.x, this.z, this.y) + this.air + 1.46 + Math.sin(pitch) * 0.7, z: at.z }
  }

  /** On a dance floor, until they walk off. */
  dance: Moves | null = null
  get act(): Act | undefined {
    if (this.hp <= 0) return { fall: Math.min(1, this.fell / 0.35), back: this.back }
    if (this.down > 0) return { fall: this.down < RISE ? this.down / RISE : Math.min(1, this.fell / 0.3), back: this.back }
    const gun = this.armed, bag = this.bag
    if (gun && (this.aiming || this.raised > 0) && this.reloading <= 0) return { gun, bag, aim: { pitch: this.pitch, twist: this.twist, kick: this.kick } }
    if (this.punch > 0) return { punch: (1 - this.punch) * (this.left ? -1 : 1) || 0.01, bag }
    if (this.dance && !this.air) return { dance: this.dance, bag }
    if (this.snack) return { snack: { what: this.snack.what, bite: Math.sin(this.snack.left * 3.4) * 1.6 }, bag }
    return gun || bag ? { gun, bag } : undefined
  }
  /** For somebody dead on their feet. */
  collapse(dt: number) {
    this.fell += dt
    this.speed = 0
  }
}
