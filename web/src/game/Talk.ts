/** Who says what, and when. The words are in lines.ts, and ui/Speech.ts puts them over people's heads. */
import { looks, persona } from '../render/wardrobe'
import type { Folk, Mood, Person, Target } from './Folk'
import { chats, halts, lines, local, showers, type Line, type Topic } from './lines'
import { angle, bearing, distance, type Point } from './Roads'

export type Speaker = Point & { y: number }
export interface Speech { who: Speaker; line: Line; /** Metres from the feet to over the head. */ lift: number; time: number; lasts: number }

const EARSHOT = 24, AT_ONCE = 3
const NEAR = 2.3 // metres to start a chat
/** What a change of mood makes people say, how likely that is, and how much more it matters than other talk. */
const moods: Partial<Record<Mood, [topic: Topic, chance: number]>> = {
  dive: ['dodge', 0.75], down: ['hurt', 0.6], fight: ['fight', 0.9], flee: ['flee', 0.22], cower: ['cower', 0.7], yield: ['yield', 1], call: ['call', 1],
}
/** These cannot wait for others to finish. */
const urgent = new Set<Topic>(['call', 'yield', 'halt', 'jacked'])

export class Talk {
  readonly now: Speech[] = []
  private readonly before = new Map<Person, Mood>()
  private readonly last = new Map<unknown, Line>()
  private readonly met = new WeakSet<Person>()
  private partner: { who: Person; asked: Speech['who']; answer: Line; due: number } | null = null
  private halt = 0
  private rained = false
  constructor(private readonly folk: Folk) {}

  /** Any line of a list but the one that came last. */
  private pick<T extends Line | readonly [Line, Line]>(list: readonly T[], key: unknown = list): T {
    const old = this.last.get(key), fresh = list.length > 1 ? list.filter((l) => l !== old) : list, line = fresh[Math.floor(Math.random() * fresh.length)]
    this.last.set(key, line as Line)
    return line
  }
  /** Somebody opens their mouth. Whoever is talking already stops for it. */
  say(who: Speaker, line: Line | Topic, lift = 1.95, first = false) {
    const words = typeof line === 'string' ? this.pick<Line>(lines[line]) : line, i = this.now.findIndex((s) => s.who === who)
    if (i >= 0) this.now.splice(i, 1)
    else if (this.now.length >= AT_ONCE) {
      if (!first) return
      this.now.shift()
    }
    this.now.push({ who, line: words, lift, time: 0, lasts: 1.7 + words[0].length * 0.055 })
  }
  clear() {
    this.now.length = 0
    this.before.clear()
    this.partner = null
  }

  /** Somebody in front of the player who has time for a chat. */
  near(player: Target): Person | undefined {
    if (!player.onFoot || player.down || this.partner) return
    let best: Person | undefined, gap = NEAR
    for (const who of this.folk.all()) {
      const far = distance(who, player)
      if ((who.mood !== 'stroll' && who.mood !== 'post') || far > gap || Math.abs(angle(bearing(player, who), player.heading)) > 1.1) continue
      best = who
      gap = far
    }
    return best
  }
  /** The player says something, and gets an answer. */
  chat(who: Person, player: Speaker, district: string) {
    const again = this.met.has(who), here = local[district]
    const [ask, answer] = again ? [chats[0][0], this.pick<Line>(lines.busy)] : this.pick(who.post?.bus && Math.random() < 0.7 ? halts : this.folk.rain > 0.3 && Math.random() < 0.7 ? showers : here && Math.random() < 0.45 ? here : chats)
    this.met.add(who)
    this.folk.set(who, 'chat', 7.5)
    this.say(player, ask, 2, true)
    this.partner = { who, asked: player, answer, due: 1.5 }
  }

  update(dt: number, player: Target & Speaker, seen: boolean) {
    for (let i = this.now.length - 1; i >= 0; i--) {
      const s = this.now[i]
      if ((s.time += dt) > s.lasts || distance(s.who, player) > EARSHOT * 1.4) this.now.splice(i, 1)
    }
    const { partner } = this
    if (partner && partner.who.mood !== 'chat') this.partner = null // scared off
    else if (partner && (partner.due -= dt) <= 0) {
      this.now.splice(0, Infinity, ...this.now.filter((s) => s.who !== partner.asked)) // their bubbles would overlap
      this.say(partner.who, partner.answer, this.lift(partner.who), true)
      this.partner = null
    }

    this.halt -= dt
    const rains = this.folk.rain > 0.2
    if (rains && !this.rained) for (const who of this.folk.walkers.filter((w) => w.mood === 'stroll' && distance(w, player) < EARSHOT).slice(0, 2)) this.say(who, 'rain', this.lift(who))
    this.rained = rains
    const around = new Set<Person>()
    for (const who of this.folk.all()) {
      if (distance(who, player) > EARSHOT) continue
      around.add(who)
      const was = this.before.get(who), { mood } = who
      this.before.set(who, mood)
      if (mood === 'duty') {
        if (!seen || this.halt > 0 || player.down) continue
        this.halt = 5 + Math.random() * 3
        this.say(who, 'halt', this.lift(who), true)
      } else if (was !== undefined && was !== mood && who.hp > 0) {
        const says = moods[mood]
        if (says && Math.random() < says[1]) this.say(who, says[0], this.lift(who), urgent.has(says[0]))
      }
    }
    for (const who of this.before.keys()) if (!around.has(who)) this.before.delete(who)
  }
  /** Over the head, lower when somebody lies on the ground. */
  lift(who: Person) {
    if (who.mood === 'down') return 1
    const { look, scale } = persona(who.as, who.role)
    return (looks[look] === 'man' ? 1.83 : 1.78) * scale + 0.22
  }
}
