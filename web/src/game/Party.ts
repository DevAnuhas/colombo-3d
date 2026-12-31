/** The parties of Port City: one on the beach every evening, one in a shed that only those hear about who were at the first, and the festival at Beach Park, where one DJ plays until the sun is up. */
import type { Scene } from 'three'
import type { People } from '../render/People'
import { QUALITY, thrift } from '../quality'
import { Stage, type Pulse, type Show } from '../render/stage'
import { Throng } from '../render/Throng'
import { STYLES } from '../render/acting'
import sets from '../sets/index.json'
import { random } from '../world/plants'
import { beach, from, lawn, PARK, SHED, yard, type Venue } from '../world/venues'
import type { Folk, Person } from './Folk'
import type { Blip } from './Jobs'
import { angle, bearing, distance, type Point } from './Roads'

interface Spot extends Point { heading: number; style: number; late: number; keen: number; stick?: number; as: number; /** For the big crowd: metres above the ground, at which share of it they turn up, whether they are there, and until when they are gone. */ y?: number; turn?: number; in?: boolean; gone?: number }
interface Party { show: Show; at: Venue; name: string; opens: number; shuts: number; /** Metres within which people turn up. */ staffed: number; spots: Spot[]; guests: Map<Spot, Person>; on: number; clock: number; dj: number; pulse: Pulse; /** Among hundreds, only those close to the player are more than a figure. */ throng?: Throng; /** Seconds since they began to run, and from where. */ away: number; scare: number }
/** What is played, how far into it, and how it gets to the ear. */
export interface Music { set: Show; time: number; at: Point; volume: number; /** The highest tones that come through, in Hz. */ clear: number; /** How far in the middle of it one is, from 0 to 1: the more, the clearer and deeper it is. */ focus: number; /** How much of the street it covers, from 0 to 1. That starts long before the dance floor. */ hold: number }

/** Where people dance: closer together the nearer they are to the stage. */
function floor(at: Venue, seed: number, count: number, wide: number, near: number, far: number): Spot[] {
  const R = random(seed), out: (Spot & { ahead: number; right: number })[] = []
  for (let tries = 0; out.length < count && tries < count * 70; tries++) {
    const ahead = near + (far - near) * R() ** 1.55, right = (R() * 2 - 1) * wide * (0.62 + 0.38 * R()), gap = 0.85 + ((ahead - near) / (far - near)) * 0.9
    if (out.some((o) => Math.hypot(o.ahead - ahead, o.right - right) < gap)) continue
    const [x, z] = from(at, ahead, right), aside = R(), mates = R() < 0.16 // some have eyes only for each other
    out.push({ x, z, ahead, right, heading: bearing({ x, z }, { x: at.x, z: at.z }) + (mates ? Math.PI * (0.5 + aside) : (aside - 0.5) * 0.5), style: Math.floor(R() * (STYLES - 1)), turn: R(), late: (R() - 0.5) * 0.09, keen: R(), stick: R() < 0.2 ? Math.floor(R() * 4) : undefined, as: 62000 + seed * 500 + Math.floor(R() * 400) })
  }
  return out.sort((a, b) => a.ahead - b.ahead)
}
/** Around the bars, in the yard and on the raised decks: they talk more than they dance. */
function lounge(count: number): Spot[] {
  const R = random(29), out: Spot[] = []
  const put = (ahead: number, right: number, heading: number, y?: number, keen = R() * 0.3) => { const [x, z] = from(lawn, ahead, right); out.push({ x, z, y, heading, style: Math.floor(R() * (STYLES - 1)), turn: R(), late: (R() - 0.5) * 0.3, keen, as: 66000 + out.length }) }
  for (const s of [-1, 1]) for (let i = 0; i < count * 0.14; i++) put(15 + (i % 3) * 1.5 + R() * 0.6, s * (24.6 + (i / (count * 0.14)) * 4.6 + R() * 0.5), lawn.heading + Math.PI - s * 0.32, 1.2, R())
  for (let i = 0; i < count * 0.12; i++) put(43.6 + R(), -8.6 + (i / (count * 0.12)) * 17, 0, 1, R() * 0.6)
  for (let i = 0; i < count * 0.6; i++) { // groups of three or four
    const g = Math.floor(i / 3.4), turn = g * 2.4, far = g < 7 ? 6.1 : 9 + (g % 5) * 2.3, ahead = 81 + Math.cos(turn) * far, right = Math.sin(turn) * far * 1.15, a = i * 1.85
    put(ahead + Math.cos(a) * 0.62, right + Math.sin(a) * 0.62, lawn.heading + a + Math.PI)
  }
  return out
}
const [hundreds, close] = QUALITY.handheld ? [230, 26] : [470, 78]

export class Parties {
  private readonly list: Party[]
  /** The festival is in sight of the beach, so each has lights of its own. */
  private readonly stages: [Stage, Stage]
  /** The one whose show is seen and heard. */
  private live: Party | null = null
  private stay = 0
  private told = ''
  /** The player has heard of the shed. */
  found = false
  /** What plays instead of the sets if the player brought music along. */
  mine: { beat: number; level: number; drop: number; title: string } | null = null
  /** Something to tell the player. */
  onWord: (text: string, seconds?: number) => void = () => {}
  onFound: () => void = () => {}
  constructor(scene: Scene, private readonly folk: Folk) {
    const [many, few] = QUALITY.handheld ? [36, 26] : [88, 56]
    const party = (show: Show, at: Venue, name: string, opens: number, shuts: number, staffed: number, spots: Spot[], dj: number): Party => ({ show, at, name, opens, shuts, staffed, spots, dj, guests: new Map(), on: 0, away: 0, scare: 0, pulse: { beat: 0, level: 0, drop: 0, on: 0 }, clock: Math.random() * sets[show].seconds })
    this.list = [
      party('beach', beach, 'Lagoon Nights', 18.2, 3.6, 170, floor(beach, 3, many, 12.5, 3.1, 27), 63001),
      party('yard', yard, '269 Underground', 21.4, 5, 95, floor(yard, 5, few, 10.5, 6.2, 27), 63018),
      party('night', lawn, 'Till Sunrise', 19.4, 5.8, 190, [...floor(lawn, 11, Math.round(hundreds * 0.82), 21, 3.8, 32), ...lounge(Math.round(hundreds * 0.18))], 63044),
    ]
    this.list[2].throng = new Throng(scene, hundreds + 40)
    this.stages = [new Stage(scene, { beach, yard }), new Stage(scene, { night: lawn })]
  }
  /** What the music does where the player is. */
  get pulse() { return this.live?.pulse ?? this.list[0].pulse }
  clear() { for (const p of this.list) { p.guests.clear(); p.away = 0; for (const spot of p.spots) spot.gone = undefined } }
  /** Everybody within so many metres of a party that is on forgets the time. */
  get slow() { return this.live && this.live.on > 0.3 && this.stay > 0 ? 0.16 : 1 }
  get blips(): Blip[] { return this.list.filter((p) => p.show !== 'yard' || this.found).map((p) => ({ x: p.at.x, z: p.at.z, icon: 'party', label: p.name })) }
  /** For tests. */
  get state() { return this.list.map((p) => ({ show: p.show, guests: p.guests.size, crowd: p.throng ? p.spots.filter((s) => s.in).length : p.guests.size, dancing: [...p.guests.values()].filter((g) => g.post?.act?.dance).length, ...p.pulse, on: p.on, focused: p === this.live })) }
  get wash() { const stage = this.live && this.stages[this.live.throng ? 1 : 0]; return stage && stage.wash.power > 0 ? stage.wash : undefined }

  private open(p: Party, hour: number, rain: number) { return (hour >= p.opens || hour < p.shuts) && (p.show !== 'beach' || rain < 0.5) }
  /** Under the roof of the shed. */
  inside(at: Point) {
    const dx = at.x - yard.x, dz = at.z - yard.z, ahead = dx * Math.sin(yard.heading) - dz * Math.cos(yard.heading), right = dx * Math.cos(yard.heading) + dz * Math.sin(yard.heading)
    return ahead > 0 && ahead < SHED.deep && Math.abs(right) < SHED.wide / 2
  }
  /** How far outside the festival's dance floor a place is, in metres. The stage faces south. */
  private beyond(at: Point) { return Math.hypot(Math.max(0, Math.abs(at.x - lawn.x) - PARK.wide), Math.max(0, lawn.z - at.z, at.z - lawn.z - PARK.yard)) }
  /** Whether somebody at this place is on a dance floor while there is music. */
  floor(at: Point & { y?: number }) {
    const { live } = this
    if (!live || live.on < 0.5 || (at.y ?? 0) > 3) return false
    return live.show === 'yard' ? this.inside(at) : live.show === 'night' ? !this.beyond(at) : distance(at, live.at) < 32 && Math.abs(angle(bearing(live.at, at), live.at.heading)) < 1.1
  }

  /** Once a second. `fresh` right after the player turned up, when it does not matter who sees it. */
  tend(player: Point, seen: (p: Point) => boolean, fresh: boolean, rain: number, hour: number) {
    const { folk } = this, here = new Set(folk.others)
    for (const p of this.list) {
      const far = distance(player, p.at), open = this.open(p, hour, rain), most = open && far < p.staffed ? Math.round(p.spots.length * thrift.share) : 0
      if (fresh && open) p.on = 1
      if (p.throng) { this.mingle(p, player, seen, fresh, open, hour, here); continue }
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

  /**
   * The festival fills up in the first hour and a half. All of its crowd are figures of the throng but for those closest to the player,
   * whose places are taken by people one can bump into, talk to and frighten.
   */
  private mingle(p: Party, player: Point, seen: (p: Point) => boolean, fresh: boolean, open: boolean, hour: number, here: Set<Person>) {
    const { folk } = this, throng = p.throng!, now = performance.now() / 1000, most = Math.round(close * thrift.share)
    if (distance(player, p.at) > 700 && !fresh) { if (p.guests.size) { for (const who of p.guests.values()) folk.remove(who); p.guests.clear() } return }
    let frightened = 0
    for (const [spot, who] of p.guests) {
      if (who.mood === 'flee' || who.mood === 'cower' || who.mood === 'dive') frightened++
      if (here.has(who) && (who.post || who.mood !== 'stroll')) continue
      p.guests.delete(spot)
      spot.gone = now + 50
    }
    if (frightened > 3 && !p.away) { p.away = 0.001; p.scare = player.x; for (const spot of p.spots) spot.gone = now + 45 + spot.turn! * 40 }
    const since = (hour - p.opens + 24) % 24, share = open ? Math.min(1, 0.4 + since / 2.5) : 0
    for (const spot of p.spots) {
      const there = spot.turn! < share && !(spot.gone && spot.gone > now)
      if (!!spot.in !== there && (fresh || (p.away && !there ? p.away > 8 : !seen(spot) || distance(spot, player) > 45 || Math.random() < 0.02))) spot.in = there
    }
    const nearest = p.away ? [] : p.spots.filter((s) => s.in && !s.y && distance(s, player) < 30).sort((a, b) => distance(a, player) - distance(b, player)), rank = new Map(nearest.map((s, i) => [s, i]))
    for (const [spot, who] of p.guests) if (who.mood === 'post' && who.speed < 0.1 && (rank.get(spot) ?? Infinity) > most * 1.3) { folk.remove(who); p.guests.delete(spot) }
    let come = fresh ? 99 : 24
    for (const spot of nearest.slice(0, most)) {
      if (!come) break
      if (p.guests.has(spot) || !folk.valid(spot, 0.2)) continue
      const who = folk.add({ x: spot.x, z: spot.z, heading: spot.heading }, 'rave', 'post', spot.as)
      who.post = { x: spot.x, z: spot.z, heading: spot.heading }
      p.guests.set(spot, who)
      come--
    }
    throng.put(p.spots.filter((s) => s.in && !p.guests.has(s)))
  }

  update(dt: number, player: Point, people: People, rain: number, night: number, hour: number) {
    this.live = null
    let best = Infinity, show: Party | null = null, shown = Infinity
    for (const p of this.list) {
      const far = distance(player, p.at), open = this.open(p, hour, rain), set = sets[p.show]
      p.on = Math.max(0, Math.min(1, p.on + (open ? dt / 3 : -dt / 5)))
      p.clock = (p.clock + dt) % set.seconds
      // The shed shuts its light in, so the beach is seen from anywhere else.
      const rank = p.show === 'yard' ? (far < 170 ? 0 : Infinity) : far
      if (p.on > 0 && far < 2600) {
        this.play(p, dt, player, people)
        if (rank < best) { best = rank; this.live = p }
        if (!p.throng && rank < shown) { shown = rank; show = p }
      }
      if (p.away) p.away = p.away > 40 || (far > 500 && p.away > 8) ? 0 : p.away + dt
      p.throng?.update(far < 700, p.pulse, p.away, p.scare)
    }
    const { live } = this, big = this.list[2]
    this.stages[0].update((show as Party | null)?.show ?? null, (show as Party | null)?.pulse ?? big.pulse, night)
    this.stages[1].update(big.on > 0 && distance(player, big.at) < 2600 ? 'night' : null, big.pulse, night)
    this.greet(player, hour, rain)
    if (!live) { this.stay = 0; return }
    const set = sets[live.show]
    this.stay = distance(player, live.at) < (live.throng ? 95 : 46) && live.on > 0.5 ? this.stay + dt : 0
    if (this.stay && live.show === 'yard' && !this.found && this.inside(player)) this.discover()
    if (live.show !== 'yard' && !this.found && this.stay > 45) this.discover('Somebody shouts in your ear: “After this, 269! The shed behind the yellow container, up north. From half past nine.”')
    if (!this.stay) { if (distance(player, live.at) > 90) this.told = ''; return }
    const track = [...set.tracks].reverse().find((t) => live.clock >= t.at)!, words = this.mine?.title ?? `${track.title} — ${track.by}`
    if (words !== this.told && this.stay > 2.5) {
      this.told = words
      this.onWord(`♪ ${words}`, 7)
    }
  }
  /** Which bar of its set a party is at, and what that does to everybody there. */
  private play({ pulse, show, clock, on, guests, at: venue, dj }: Party, dt: number, player: Point, people: People) {
    const set = sets[show], beat = (clock * set.bpm) / 60, bar = Math.floor(beat / 4), at = (i: number) => Number(set.bars[(i + set.bars.length) % set.bars.length]) / 9
    const jump = (i: number) => Math.max(0, at(i) - (at(i - 1) + at(i - 2) + at(i - 3)) / 3)
    pulse.beat = beat
    pulse.on = on
    pulse.level += (at(bar) - pulse.level) * Math.min(1, dt * 6)
    pulse.drop = 0
    for (let i = 0; i < 4; i++) { const j = jump(bar - i); if (j > 0.3) pulse.drop = Math.max(pulse.drop, Math.min(1, j * 2) * (1 - (beat / 4 - bar + i) / 4)) }
    if (this.mine) { pulse.beat = this.mine.beat; pulse.level = this.mine.level; pulse.drop = this.mine.drop }
    for (const [spot, who] of guests) {
      if (!who.post) continue
      const up = Math.max(0, Math.min(1, (pulse.level - 0.5) * 2 + spot.keen * 0.9 - 0.75 + pulse.drop * 0.8))
      who.post.act = on > 0.4 ? { dance: { beat: pulse.beat + spot.late, style: spot.style, up }, stick: spot.stick } : undefined
    }
    if (on > 0.1 && distance(player, venue) < 220) { // whoever plays is out of reach
      const [ahead, y] = { beach: [-4.25, 1.9], yard: [3.15, 0.42], night: [-4.8, 2.3] }[show], [x, z] = from(venue, ahead, Math.sin(pulse.beat * 0.07) * 0.35)
      people.walk(dj, 'rave', { x, y, z, heading: venue.heading, speed: 0, act: { dance: { beat: pulse.beat, style: STYLES - 1, up: Math.min(1, pulse.level * 0.5 + pulse.drop) } } }, dt, dj)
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
    this.onWord(this.open(near, 21.5, 0) && rain > 0.5 && near.show === 'beach' && this.open(near, hour, 0) ? `${near.name}: waiting for the rain to stop` : `${near.name} starts ${{ beach: 'after sunset', yard: 'at half past nine in the evening', night: 'at half past seven in the evening' }[near.show]}`, 5)
  }

  /** What there is to hear for an ear at this place, `up` metres above the ground. */
  music(ear: Point, up: number): Music | null {
    let best: Music | null = null
    for (const p of this.list) {
      const far = Math.hypot(distance(ear, p.at), up), night = p.show === 'night', edge = night ? Math.hypot(this.beyond(ear), up) : Math.max(0, far - 26)
      if (p.on < 0.02 || far > (night ? 900 : 420)) continue
      const out = p.show === 'yard' && !this.inside(ear), over = night ? edge / 62 : Math.max(0, far - (out ? 30 : 20)) / (p.show === 'yard' ? 26 : 38), focus = p.on * (p.show === 'yard' ? (out || up > 6 ? 0 : 1) : 1 - Math.min(1, edge / 24)), volume = (p.on * (out ? 0.55 : 1)) / (1 + over ** 1.7)
      if (volume > 0.012 && (!best || volume > best.volume)) best = { set: p.show, time: p.clock, at: p.at, volume, focus, hold: Math.max(focus, Math.min(p.on, 2.6 * Math.max(0, volume - 0.05))), clear: out ? 170 : Math.max(220, 18000 / (1 + ((night ? edge * 1.2 : far) / 55) ** 1.6)) }
    }
    return best
  }
  /** The tape is what counts: lights and dancers follow it. */
  sync(set: Show, time: number, dt: number) {
    const p = this.list.find((o) => o.show === set)!, off = time - p.clock
    p.clock = Math.abs(off) > 0.3 ? time : p.clock + off * Math.min(1, dt * 5)
  }
}
