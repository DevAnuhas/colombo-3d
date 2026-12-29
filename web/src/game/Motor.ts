/** One vehicle off the rails, and whoever drives it. */
import type { Role } from '../render/wardrobe'
import type { Collision } from '../ride/Collision'
import { Vehicle } from '../ride/Vehicle'
import type { Fields } from '../world/surfaces'
import { handling, type Car, type Kind } from './Handling'
import { along, distance, type Point } from './Roads'

const SMOKES = 0.35 // share of the health below which it smokes
export const FUSE = 4.5 // seconds from the first flames to the bang

/** Whoever sits in it. `as` picks who that is, `id` tells them apart from everybody else. */
export interface Occupant { id: number; as: number; role: Role | 'officer' }
export type Errand = 'wait' | 'leave' | 'flee' | 'chase' | 'park'
export interface Pilot { errand: Errand; time: number; pace: number; path: Point[]; reroute: number; stuck: number; back: number; turn: number; goal: Point | null; /** Metres to the left of the middle of the road. */ keep: number; ram: boolean }

export const pilot = (errand: Errand, pace = 9): Pilot => ({ errand, pace, time: 0, path: [], reroute: 0, stuck: 0, back: 0, turn: 1, goal: null, keep: 1.9, ram: false })

export const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n))

export class Motor extends Vehicle {
  hp: number
  readonly full: number
  /** How far the front, the back, the left and the right side are pushed in, from 0 to 1. */
  readonly dents: [number, number, number, number] = [0, 0, 0, 0]
  driver: Occupant | null = null
  /** Picks the passengers, if there are any. */
  guests?: number
  pilot: Pilot | null = null
  /** The player has driven it, or a job is about it, so it stays where it is. */
  owned = false
  siren = false
  honk = 0
  /** Seconds until a burning one blows up. */
  fuse = Infinity
  wreck = false
  /** Seconds since the player knocked it about. */
  grudge = Infinity
  constructor(collision: Collision, bounds: { x0: number; z0: number; x1: number; z1: number }, protected readonly ground: Fields, readonly id: number, readonly kind: Kind, public color: string) {
    super(collision, bounds, (x, z, near) => ground.rise(x, z, near))
    this.spec = handling[kind]
    this.hp = this.full = 1000 * this.spec.tough
  }
  get car(): Car {
    const { kind, color, x, y, z, heading, speed, steer, braking } = this
    return { kind, color, x, y, z, heading, speed, steer, braking }
  }
  /** Off the ground. */
  get aloft() { return false }
  get pace() { return Math.hypot(this.speed, this.slip) }
  get smokes() { return !this.wreck && this.hp < this.full * SMOKES }
  /** The nearest place on its middle line. */
  spine(p: Point) {
    const dx = p.x - this.x, dz = p.z - this.z, sin = Math.sin(this.heading), cos = Math.cos(this.heading)
    return along(this, this.heading, clamp(dx * sin - dz * cos, this.spec.span))
  }
  /** From its side to a point. */
  gap(p: Point) { return distance(this.spine(p), p) - this.spec.radius }
  hurt(damage: number) {
    if (this.wreck) return
    this.hp -= damage
    if (this.hp <= 0 && this.fuse === Infinity) this.fuse = FUSE
  }
  /** Push the bodywork in where something hit it. */
  dent(at: Point, blow: number) {
    const dx = at.x - this.x, dz = at.z - this.z, sin = Math.sin(this.heading), cos = Math.cos(this.heading)
    const ahead = (dx * sin - dz * cos) / (this.spec.span + this.spec.radius), aside = (dx * cos + dz * sin) / this.spec.radius
    const side = Math.abs(ahead) > Math.abs(aside) * 0.8 ? (ahead > 0 ? 0 : 1) : aside < 0 ? 2 : 3
    this.dents[side] = Math.min(1, this.dents[side] + Math.max(0, blow - 1.5) * 0.05)
  }
}
