/** Food carts on the pavements: where they stand, who sells there, who eats there, and what the player can buy. */
import { Color, type Scene } from 'three'
import { Carts, type Fare } from '../render/carts'
import type { Collision } from '../ride/Collision'
import type { Fields } from '../world/surfaces'
import type { Folk, Person } from './Folk'
import { along, bearing, distance, type Point, type Roads } from './Roads'

/** What it costs, how much health it gives back, and what it is called. */
export const menu: Record<Fare, { price: number; hp: number; name: string }> = {
  thambili: { price: 200, hp: 35, name: 'a king coconut' }, isso: { price: 150, hp: 25, name: 'an isso vade' }, kottu: { price: 850, hp: 100, name: 'a kottu' },
}
const SIGHT = 200, STAFFED = 125 // metres: how far away carts are drawn, and people stand at them
const EVERY = 7 // one in so many stretches of road has a cart
const PAINTS = ['#c0241c', '#1f6f9e', '#d9971f', '#2f7a43', '#8a2f6b', '#d4551f']
/** Kottu has a rhythm. How hard each of these strokes is; the blades come down twice in a round. */
const BEAT = [1, 0.55, 0.8, 0.5, 1, 0.6, 0, 0.7, 1, 0.55, 0.9, 0, 1, 1, 0, 0.6], ROUNDS = 3.1
/** The promenade at Galle Face, and corners where there is always something to eat. */
const known: [fare: Fare, x: number, z: number][] = [
  ['isso', -30, 345], ['thambili', -14, 402], ['kottu', 4, 470], ['isso', 14, 540], ['thambili', 33, 610], ['isso', 1010, -1090], ['kottu', 640, -1000], ['thambili', 760, -860], ['kottu', 330, 1120], ['thambili', 480, 1620], ['kottu', 545, 2400], ['isso', 430, 2010], ['thambili', 1650, 1720],
]

interface Stall extends Point { fare: Fare; heading: number; color: Color; luck: number; free: boolean; ready: boolean; /** There turned out to be no room. */ dead: boolean; seller: Person | null; guests: Person[]; /** Rounds chopped, the stroke that was heard last, and seconds until it stops or goes on. */ round: number; stroke: number; turn: number; chops: boolean }

export class Stalls {
  private readonly list: Stall[] = []
  private readonly carts: Carts
  private shown = { x: Infinity, z: Infinity }
  /** A blade meets the hot plate. */
  onChop: (at: Point, force: number) => void = () => {}
  constructor(scene: Scene, roads: Roads, private readonly folk: Folk, private readonly collision: Collision, private readonly fields: Fields) {
    this.carts = new Carts(scene)
    const add = (fare: Fare, p: Point, heading: number, luck: number, free: boolean) => this.list.push({ ...p, fare, heading, luck, free, color: new Color(PAINTS[(luck >> 3) % PAINTS.length]), ready: false, dead: false, seller: null, guests: [], round: 0, stroke: 0, turn: 0, chops: false })
    known.forEach(([fare, x, z], i) => add(fare, { x, z }, 0, 977 * (i + 1), true))
    for (const line of roads.segments) {
      const luck = Math.abs(Math.imul(Math.round(line.a.x * 17 + line.a.z * 5), 0x9e3779b1)) >>> 7
      if (line.length < 26 || luck % EVERY) continue
      const side = luck & 512 ? 1 : -1, at = along(line.a, line.heading, line.length * (0.3 + ((luck >> 6) % 40) / 100), side * (line.half + 2.6))
      add((['thambili', 'kottu', 'isso', 'thambili', 'kottu'] as const)[(luck >> 11) % 5], at, line.heading + (side > 0 ? -Math.PI / 2 : Math.PI / 2), luck, false)
    }
  }

  /** Nobody is there any more. The carts stay. */
  clear() {
    for (const s of this.list) { s.seller = null; s.guests = [] }
  }

  /** Room for the cart, whoever stands behind it, and somebody in front. */
  private fits(at: Point, heading: number) {
    const { folk } = this
    return folk.valid(at, 0.95) && [-0.75, 0.75].every((d) => folk.valid(along(at, heading, 0, d), 0.6)) && folk.valid(along(at, heading, -1.05), 0.3) && folk.valid(along(at, heading, 1.35), 0.3)
  }
  private settle(s: Stall) {
    const turns = s.free ? [Math.PI / 2 + 0.28, -Math.PI / 2 + 0.28] : [s.heading] // at Galle Face they look at the lawn or at the sea
    for (let i = 0; i < (s.free ? 60 : 10); i++) {
      const at = s.free ? along(s, i * 2.4, 0.9 * Math.sqrt(i) * 1.6) : along(s, s.heading, -0.35 * i), heading = turns[(s.luck >> 5) % turns.length]
      if (!this.fits(at, heading)) continue
      Object.assign(s, at, { heading, ready: true })
      this.collision.addPosts('carts', [-0.62, 0, 0.62].flatMap((d) => { const p = along(at, heading, 0, d); return [p.x, p.z, 0.42] }))
      return true
    }
    return false
  }

  /** Once a second. `fresh` right after the player turned up, when it does not matter who sees it. */
  tend(player: Point, seen: (p: Point) => boolean, fresh: boolean, rain: number) {
    let changed = distance(player, this.shown) > 25
    const { folk } = this, here = new Set(folk.others), hidden = (p: Point) => fresh || !seen(p)
    for (const s of this.list) {
      const far = distance(s, player)
      if (!s.ready) {
        if (far < SIGHT && far > 5 && !s.dead && !this.fields.wet(s.x, s.z) && hidden(s)) { // it is wet everywhere until the map is there
          if (this.settle(s)) changed = true
          else s.dead = true
        }
        continue
      }
      if (s.seller && !here.has(s.seller)) s.seller = null
      s.guests = s.guests.filter((g) => here.has(g))
      if (far > STAFFED + 25) {
        for (const who of [s.seller, ...s.guests]) if (who) folk.remove(who)
        s.seller = null
        s.guests = []
        continue
      }
      if (far > STAFFED || !hidden(s)) continue
      if (!s.seller) {
        const at = along(s, s.heading, -0.86)
        s.seller = folk.add({ ...at, heading: s.heading }, 'tuk', 'post', 40000 + (s.luck % 9000))
        s.seller.post = { ...at, heading: s.heading, cart: s.fare }
      }
      const want = rain > 0.4 ? 0 : [1, 2, 0, 3, 1, 2][(s.luck >> 9) % 6]
      while (s.guests.length > want) folk.remove(s.guests.pop()!)
      if (s.guests.length < want) {
        const n = s.guests.length, at = along(s, s.heading, 1.15 + (n % 2) * 0.35, [-0.5, 0.35, 1.15][n]), heading = n === 1 ? s.heading + Math.PI * 0.8 : bearing(at, s) + (n - 0.5) * 0.4
        if (!folk.valid(at)) continue
        const who = folk.add({ ...at, heading }, 'street', 'post', 50000 + (s.luck % 9000) + n)
        who.post = { ...at, heading, cart: s.fare }
        s.guests.push(who)
      }
    }
    if (!changed) return
    this.shown = { x: player.x, z: player.z }
    this.carts.show(this.list.filter((s) => s.ready && distance(s, player) < SIGHT + 40).map((s) => ({ ...s, y: this.fields.rise(s.x, s.z) + this.fields.height(s.x, s.z) })))
  }

  update(dt: number, player: Point) {
    for (const s of this.list) {
      const { seller } = s
      if (!seller || distance(s, player) > 70) continue
      if ((s.turn -= dt) < 0) { s.chops = !s.chops; s.turn = s.chops ? 5 + this.folk.dice() * 7 : 2 + this.folk.dice() * 4 }
      const busy = seller.mood === 'post' && seller.speed < 0.1
      if (s.fare === 'kottu' && s.chops && busy) {
        s.round += dt * ROUNDS
        const stroke = Math.floor(s.round * 2)
        if (stroke !== s.stroke) { s.stroke = stroke; const force = BEAT[stroke % BEAT.length]; if (force) this.onChop(s, force) }
        seller.post!.act = { chop: s.round % 1 }
      } else seller.post!.act = undefined
      s.guests.forEach((g, i) => {
        if (!g.post || i === 2) return // is still waiting for theirs
        const t = g.time * 0.22 + i * 0.4
        g.post.act = { snack: { what: s.fare, bite: Math.max(0, Math.sin(t * Math.PI * 2)) * 2 - 0.5 } }
      })
    }
  }

  /** The cart in front of the player, while somebody sells there. */
  at(p: Point & { y?: number }) {
    return (p.y ?? 0) > 3 ? undefined : this.list.find((s) => s.ready && s.seller?.mood === 'post' && distance(s, p) < 1.9 && distance(s.seller, s) < 1.5)
  }
  /** Carts that are up, for tests. */
  get open() { return this.list.filter((s) => s.ready).map(({ x, z, heading, fare, seller, guests }) => ({ x, z, heading, fare, staffed: !!seller, guests: guests.length })) }
}
