/** Two parties in Port City: one on the beach every evening, and one in a shed that only those hear about who were at the first. */
import type { Scene } from 'three'
import type { People } from '../render/People'
import { QUALITY, thrift } from '../quality'
import { Stage, type Pulse, type Show } from '../render/stage'
import { STYLES } from '../render/acting'
import sets from '../sets/index.json'
import { random } from '../world/plants'
import { beach, from, SHED, yard, type Venue } from '../world/venues'
import type { Folk, Person } from './Folk'
import type { Blip } from './Jobs'
import { angle, bearing, distance, type Point } from './Roads'

interface Spot extends Point { heading: number; style: number; late: number; keen: number; stick?: number; as: number }
interface Party { show: Show; at: Venue; name: string; opens: number; shuts: number; /** Metres within which people turn up. */ staffed: number; spots: Spot[]; guests: Map<Spot, Person>; on: number; clock: number; dj: number }
/** What is played, how far into it, and how it gets to the ear. */
export interface Music { set: Show; time: number; at: Point; volume: number; /** The highest tones that come through, in Hz. */ clear: number }

/** Where people dance: closer together the nearer they are to the stage. */
function floor(at: Venue, seed: number, count: number, wide: number, near: number, far: number): Spot[] {
  const R = random(seed), out: (Spot & { ahead: number; right: number })[] = []
  for (let tries = 0; out.length < count && tries < 6000; tries++) {
    const ahead = near + (far - near) * R() ** 1.55, right = (R() * 2 - 1) * wide * (0.62 + 0.38 * R()), gap = 0.85 + ((ahead - near) / (far - near)) * 0.9
    if (out.some((o) => Math.hypot(o.ahead - ahead, o.right - right) < gap)) continue
    const [x, z] = from(at, ahead, right), aside = R(), mates = R() < 0.16 // some have eyes only for each other
    out.push({ x, z, ahead, right, heading: bearing({ x, z }, { x: at.x, z: at.z }) + (mates ? Math.PI * (0.5 + aside) : (aside - 0.5) * 0.5), style: Math.floor(R() * (STYLES - 1)), late: (R() - 0.5) * 0.09, keen: R(), stick: R() < 0.2 ? Math.floor(R() * 4) : undefined, as: 62000 + seed * 500 + Math.floor(R() * 400) })
  }
  return out.sort((a, b) => a.ahead - b.ahead)
}

export class Parties {
  private readonly list: Party[]
  private readonly stage: Stage
  readonly pulse: Pulse = { beat: 0, level: 0, drop: 0, on: 0 }
  /** The one whose show is seen and heard. */
  private live: Party | null = null
  private stay = 0
  private told = ''
  /** The player has heard of the shed. */
  found = false
  /** Something to tell the player. */
  onWord: (text: string, seconds?: number) => void = () => {}
  onFound: () => void = () => {}
  constructor(scene: Scene, private readonly folk: Folk) {
    const [many, few] = QUALITY.handheld ? [36, 26] : [88, 56]
    const party = (show: Show, at: Venue, name: string, opens: number, shuts: number, staffed: number, spots: Spot[], dj: number): Party => ({ show, at, name, opens, shuts, staffed, spots, dj, guests: new Map(), on: 0, clock: Math.random() * sets[show].seconds })
    this.list = [
      party('beach', beach, 'Lagoon Nights', 18.2, 3.6, 170, floor(beach, 3, many, 12.5, 3.1, 27), 63001),
      party('yard', yard, '269 Underground', 21.4, 5, 95, floor(yard, 5, few, 10.5, 6.2, 27), 63018),
    ]
    this.stage = new Stage(scene, { beach, yard })
  }
  clear() { for (const p of this.list) p.guests.clear() }
  /** Everybody within so many metres of a party that is on forgets the time. */
  get slow() { return this.live && this.live.on > 0.3 && this.stay > 0 ? 0.16 : 1 }
  get blips(): Blip[] { return this.list.filter((p) => p.show === 'beach' || this.found).map((p) => ({ x: p.at.x, z: p.at.z, icon: 'party', label: p.name })) }
  /** For tests. */
  get state() { return this.list.map((p) => ({ show: p.show, on: p.on, guests: p.guests.size, dancing: [...p.guests.values()].filter((g) => g.post?.act?.dance).length, ...(p === this.live ? this.pulse : {}), on2: p === this.live })) }
  get wash() { return this.live && this.stage.wash.power > 0 ? this.stage.wash : undefined }

  private open(p: Party, hour: number, rain: number) { return (hour >= p.opens || hour < p.shuts) && (p.show === 'yard' || rain < 0.5) }
  /** Under the roof of the shed. */
  inside(at: Point) {
    const dx = at.x - yard.x, dz = at.z - yard.z, ahead = dx * Math.sin(yard.heading) - dz * Math.cos(yard.heading), right = dx * Math.cos(yard.heading) + dz * Math.sin(yard.heading)
    return ahead > 0 && ahead < SHED.deep && Math.abs(right) < SHED.wide / 2
  }
  /** Whether somebody at this place is on a dance floor while there is music. */
  floor(at: Point & { y?: number }) {
    const { live } = this
    if (!live || live.on < 0.5 || (at.y ?? 0) > 3) return false
    return live.show === 'yard' ? this.inside(at) : distance(at, live.at) < 32 && Math.abs(angle(bearing(live.at, at), live.at.heading)) < 1.1
  }

  /** Once a second. `fresh` right after the player turned up, when it does not matter who sees it. */
  tend(player: Point, seen: (p: Point) => boolean, fresh: boolean, rain: number, hour: number) {
    const { folk } = this, here = new Set(folk.others)
    for (const p of this.list) {
      const far = distance(player, p.at), open = this.open(p, hour, rain), most = open && far < p.staffed ? Math.round(p.spots.length * thrift.share) : 0
      if (fresh && open) p.on = 1
      for (const [spot, who] of p.guests) {
        if (here.has(who) && (who.post || who.mood !== 'stroll')) { if (most || (far < p.staffed + 40 && seen(who))) continue; folk.remove(who) }
        p.guests.delete(spot)
      }
      let come = fresh ? 99 : 7
      for (const spot of p.spots.slice(0, most)) {
        if (!come) break
        if (p.guests.has(spot)) continue
        // They walk up from behind the crowd if somebody is watching.
        const [bx, bz] = from(p.at, p.show === 'yard' ? SHED.deep + 6 : 46, (spot.keen - 0.5) * 9), hidden = fresh || !seen(spot), at = hidden ? spot : { x: bx, z: bz }
        if (!folk.valid(spot, 0.25) || (!hidden && (seen(at) || come < 5))) continue
        const who = folk.add({ x: at.x, z: at.z, heading: spot.heading }, 'rave', 'post', spot.as)
        who.post = { x: spot.x, z: spot.z, heading: spot.heading }
        p.guests.set(spot, who)
        come--
      }
    }
  }

  update(dt: number, player: Point, people: People, rain: number, night: number, hour: number) {
    const { pulse } = this
    this.live = null
    let best = Infinity
    for (const p of this.list) {
      const far = distance(player, p.at), open = this.open(p, hour, rain), set = sets[p.show]
      p.on = Math.max(0, Math.min(1, p.on + (open ? dt / 3 : -dt / 5)))
      p.clock = (p.clock + dt) % set.seconds
      // The shed shuts its light in, so the beach is seen from anywhere else.
      const rank = p.show === 'yard' ? (far < 170 ? 0 : Infinity) : far
      if (p.on > 0 && rank < best && far < 2600) { best = rank; this.live = p }
    }
    const { live } = this
    if (!live) { this.stage.update(null, undefined, pulse, night); this.stay = 0; return this.greet(player, hour, rain) }
    const set = sets[live.show], beat = (live.clock * set.bpm) / 60, bar = Math.floor(beat / 4), at = (i: number) => Number(set.bars[(i + set.bars.length) % set.bars.length]) / 9
    const jump = (i: number) => Math.max(0, at(i) - (at(i - 1) + at(i - 2) + at(i - 3)) / 3)
    pulse.beat = beat
    pulse.on = live.on
    pulse.level += (at(bar) - pulse.level) * Math.min(1, dt * 6)
    pulse.drop = 0
    for (let i = 0; i < 4; i++) { const j = jump(bar - i); if (j > 0.3) pulse.drop = Math.max(pulse.drop, Math.min(1, j * 2) * (1 - (beat / 4 - bar + i) / 4)) }
    this.stage.update(live.show, live.at, pulse, night)

    for (const [spot, who] of live.guests) {
      if (!who.post) continue
      const up = Math.max(0, Math.min(1, (pulse.level - 0.5) * 2 + spot.keen * 0.9 - 0.75 + pulse.drop * 0.8))
      who.post.act = live.on > 0.4 ? { dance: { beat: beat + spot.late, style: spot.style, up }, stick: spot.stick } : undefined
    }
    if (live.on > 0.1 && distance(player, live.at) < 220) { // whoever plays is out of reach
      const [ahead, y] = live.show === 'beach' ? [-4.25, 1.9] : [3.15, 0.42], [x, z] = from(live.at, ahead, Math.sin(beat * 0.07) * 0.35)
      people.walk(live.dj, 'rave', { x, y, z, heading: live.at.heading, speed: 0, act: { dance: { beat, style: STYLES - 1, up: Math.min(1, pulse.level * 0.5 + pulse.drop) } } }, dt, live.dj)
    }
    this.greet(player, hour, rain)
    this.stay = distance(player, live.at) < 46 && live.on > 0.5 ? this.stay + dt : 0
    if (this.stay && live.show === 'yard' && !this.found && this.inside(player)) this.discover()
    if (live.show === 'beach' && !this.found && this.stay > 45) this.discover('Somebody shouts in your ear: “After this, 269! The shed behind the yellow container, up north. From half past nine.”')
    if (!this.stay) { if (distance(player, live.at) > 90) this.told = ''; return }
    const track = [...set.tracks].reverse().find((t) => live.clock >= t.at)!, words = `${track.title} — ${track.by}`
    if (words !== this.told && this.stay > 2.5) {
      this.told = words
      this.onWord(`♪ ${words}`, 7)
    }
  }
  private discover(words?: string) {
    this.found = true
    if (words) this.onWord(words, 9)
    this.onFound()
  }
  /** By day only the stage is there. */
  private greet(player: Point, hour: number, rain: number) {
    const near = this.list.find((p) => distance(player, p.at) < 40 && p.on < 0.05)
    if (!near || this.told === near.name || (near.show === 'yard' && !this.found)) return
    this.told = near.name
    this.onWord(this.open(near, 21.5, 0) && rain > 0.5 && near.show === 'beach' && this.open(near, hour, 0) ? `${near.name}: waiting for the rain to stop` : `${near.name} starts ${near.show === 'beach' ? 'after sunset' : 'at half past nine in the evening'}`, 5)
  }

  /** What there is to hear for an ear at this place, `up` metres above the ground. */
  music(ear: Point, up: number): Music | null {
    let best: Music | null = null
    for (const p of this.list) {
      const far = Math.hypot(distance(ear, p.at), up)
      if (p.on < 0.02 || far > 420) continue
      const out = p.show === 'yard' && !this.inside(ear), over = Math.max(0, far - (out ? 30 : 20)) / (p.show === 'yard' ? 26 : 38), volume = (p.on * (out ? 0.55 : 1)) / (1 + over ** 1.7)
      if (volume > 0.012 && (!best || volume > best.volume)) best = { set: p.show, time: p.clock, at: p.at, volume, clear: out ? 170 : Math.max(220, 18000 / (1 + (far / 55) ** 1.6)) }
    }
    return best
  }
  /** The tape is what counts: lights and dancers follow it. */
  sync(set: Show, time: number, dt: number) {
    const p = this.list.find((o) => o.show === set)!, off = time - p.clock
    p.clock = Math.abs(off) > 0.3 ? time : p.clock + off * Math.min(1, dt * 5)
  }
}
