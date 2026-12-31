/** What makes the streets busy besides traffic and people walking by: bus halts, food carts, dogs, crows, kites and parties. */
import type { Scene } from 'three'
import { QUALITY } from '../quality'
import { Animals } from '../render/Animals'
import type { People } from '../render/People'
import type { Collision } from '../ride/Collision'
import type { SceneData } from '../street/scene'
import type { Traffic } from '../street/Traffic'
import type { Fields } from '../world/surfaces'
import { Crows } from './Crows'
import type { Folk, Target } from './Folk'
import { Halts } from './Halts'
import { Kites } from './Kites'
import { Parties } from './Party'
import type { Motor } from './Motors'
import type { Point, Roads } from './Roads'
import { Stalls } from './Stalls'
import { Strays } from './Strays'

export class StreetLife {
  readonly halts: Halts
  readonly stalls: Stalls
  readonly strays: Strays
  readonly crows: Crows
  readonly kites: Kites
  readonly parties: Parties
  private readonly animals: Animals
  /** Seconds until somebody looks after it all, and since the player turned up here. */
  private due = 0
  private since = 0
  constructor(scene: Scene, data: SceneData, roads: Roads, folk: Folk, collision: Collision, fields: Fields, traffic: Traffic) {
    const [dogs, flocks] = QUALITY.handheld ? [5, 2] : [8, 4]
    this.halts = new Halts(data, folk, traffic)
    this.stalls = new Stalls(scene, roads, folk, collision, fields)
    this.strays = new Strays(folk, collision, fields, dogs)
    this.crows = new Crows(data, folk, fields, flocks)
    this.kites = new Kites(scene, folk, fields)
    this.parties = new Parties(scene, folk)
    this.animals = new Animals(scene, dogs, flocks * 7)
  }
  clear() {
    for (const part of [this.halts, this.stalls, this.strays, this.crows, this.kites, this.parties]) part.clear()
    this.due = this.since = 0
  }
  scare(at: Point, reach: number) {
    this.strays.scare(at, reach * 0.8)
    this.crows.scare(at, reach * 1.2)
  }
  /** `cars` is everything on wheels but what the player drives. */
  update(dt: number, now: number, player: Target, ride: Motor | null, cars: (Point & { heading: number; speed: number; y: number })[], seen: (p: Point) => boolean, people: People, { night, hour = 12, weather: { storm, rain } }: { night: number; hour?: number; weather: { storm: number; rain: number } }) {
    const { halts, stalls, strays, crows, kites, parties, animals } = this
    this.since += dt
    if ((this.due -= dt) < 0) {
      const fresh = this.since < 1.6 // the street is busy from the start, so at first they may turn up in view
      this.due = fresh ? 0.12 : 1
      stalls.tend(player, seen, fresh, rain) // the carts first: everybody else keeps clear of them
      halts.tend(player, seen, fresh)
      strays.tend(player, seen, fresh)
      crows.tend(player, seen, fresh)
      kites.tend(player, seen, fresh, rain, night)
      parties.tend(player, seen, fresh, rain, hour)
    }
    halts.update(dt, player)
    stalls.update(dt, player)
    kites.update(dt, now, player, rain, storm, night)
    parties.update(dt, player, people, rain, night, hour)
    animals.begin()
    strays.update(dt, player, ride, ride ? [ride, ...cars] : cars, animals)
    crows.update(dt, player, [player, ...strays.pack.filter((d) => d.speed > 2)], night > 0.6 || rain > 0.3, animals)
    animals.finish()
  }
}
