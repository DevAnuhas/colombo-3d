/**
 * Who says what, and when. Shouts are in lines.ts and conversations in conversations.ts; Audio.ts speaks them and ui/Speech.ts
 * can write them over people's heads. Strangers also talk to each other and on the phone, whether the player listens or not.
 */
import { looks, persona } from '../render/wardrobe'
import { scenes, type Scene, type When } from './conversations'
import type { Folk, Mood, Person, Target } from './Folk'
import { lines, type Line, type Topic } from './lines'
import { angle, bearing, distance, type Point } from './Roads'
import { voiceOf, type Voice } from './voices'

export type Speaker = Point & { y: number }
export interface Speech {
  who: Speaker
  line: Line
  voice: Voice
  /** Metres from the feet to over the head. */
  lift: number
  /** Below zero until a scream or a gasp has made way for words. */
  time: number
  lasts: number
  /** Whether it is spoken aloud, once that is known. Audio.ts says so, and how long it really takes. */
  heard?: boolean
}

const EARSHOT = 24, AT_ONCE = 3
const NEAR = 2.3 // metres to start a chat
const OVERHEARD = 15 // metres within which strangers start talking to each other
const FORGOTTEN = 25 // scenes later, strangers may say the same again
/** What a change of mood makes people say, how likely that is, and how much more it matters than other talk. */
const moods: Partial<Record<Mood, [topic: Topic, chance: number]>> = {
  dive: ['dodge', 0.75], down: ['hurt', 0.6], fight: ['fight', 0.9], flee: ['flee', 0.22], cower: ['cower', 0.7], yield: ['yield', 1], call: ['call', 1],
}
/** Seconds in which they gasp, groan or scream first. */
const breath: Partial<Record<Topic, number>> = { dodge: 0.3, hurt: 0.5, flee: 0.8 }
/** A scene that is being played. */
interface Play { scene: Scene; cast: Partial<Record<Voice, Speaker | Person>>; turn: number; spoken?: Speech; /** Seconds until the next turn. */ gap: number }
/** These cannot wait for others to finish. */
const urgent = new Set<Topic>(['call', 'yield', 'halt', 'jacked'])

export class Talk {
  readonly now: Speech[] = []
  private readonly before = new Map<Person, Mood>()
  private readonly last = new Map<Topic, Line[]>()
  /** How often the player has talked to somebody. */
  private readonly met = new WeakMap<Person, number>()
  /** Who has phoned already. Nobody hangs up and rings the next one. */
  private readonly phoned = new WeakSet<Person>()
  /** The player's own conversation, and one between others. */
  private mine: Play | null = null
  private theirs: Play | null = null
  private quiet = 2
  private halt = 0
  private rained = false
  /** The time of day, as the sky has it. */
  hour = ''
  /** Whether a line has been recorded. While people speak aloud, only scenes that can be heard from beginning to end are played. */
  recorded: (voice: Voice, words: string) => boolean = () => true
  /** `heard` are the scenes that were played, the latest last. It is kept, so that the next visit starts with something new. */
  constructor(private readonly folk: Folk, private readonly heard: string[] = []) {}

  /** What will be said soon, so that its recording can be here by then. */
  get next(): Pick<Speech, 'voice' | 'line'> | null {
    const play = this.mine ?? this.theirs, turn = play?.scene.turns[play.turn + (play.spoken ? 1 : 0)]
    return turn ? { voice: turn.by, line: turn.line } : null
  }
  /** Who is in a conversation, for tests. */
  get plays() { return [this.mine, this.theirs].flatMap((p) => (p ? [{ id: p.scene.id, kind: p.scene.kind, turn: p.turn }] : [])) }

  /** Any line about something but the ones that came last. */
  private pick(topic: Topic, voice: Voice): Line {
    const all = (lines[topic] as Line[]).filter(([, , only]) => !only || !voice.startsWith('woman')), recent = this.last.get(topic) ?? [], fresh = all.filter((l) => !recent.includes(l)), line = (fresh.length ? fresh : all)[Math.floor(Math.random() * (fresh.length || all.length))]
    this.last.set(topic, [...recent, line].slice(-Math.max(1, Math.ceil(all.length * 0.6))))
    return line
  }
  /** A scene that suits, and that nobody has heard yet. Once all of them were, one of those that were longest ago, or none if that was `lately`. */
  private choose(fits: (scene: Scene) => boolean, lately = 0): Scene | undefined {
    const recent = new Set(lately ? this.heard.slice(-lately) : []), able = scenes.filter((s) => fits(s) && !recent.has(s.id) && s.turns.every(({ by, line }) => this.recorded(by, line[0])))
    // The same words from somebody else are no news either.
    const age = new Map(this.heard.map((id, i) => [id, i])), fresh = able.filter((s) => !age.has(s.id))
    const special = fresh.filter((s) => s.when !== 'any' || s.district), list = special.length && Math.random() < 0.6 ? special : fresh.length ? fresh : able.sort((a, b) => age.get(a.id)! - age.get(b.id)!).slice(0, Math.ceil(able.length / 3))
    const scene = list[Math.floor(Math.random() * list.length)]
    if (!scene) return
    const i = this.heard.indexOf(scene.id)
    if (i >= 0) this.heard.splice(i, 1)
    this.heard.push(scene.id)
    return scene
  }
  /** Is this the time and the place for it? */
  private suits(when: When, who: Person) {
    if (when === 'bus') return !!who.post?.bus
    if (when === 'cart') return !!who.post?.cart
    if (when === 'rain') return this.folk.rain > 0.3
    return when === 'any' || when === (this.hour === 'Night' ? 'night' : this.hour === 'Morning' ? 'morning' : this.hour === 'Noon' ? '' : 'evening')
  }

  /** Somebody opens their mouth. Whoever is talking already stops for it. */
  say(who: Speaker | Person, line: Line | Topic, lift = 1.95, first = false, voice: Voice = 'as' in who ? voiceOf(who.as, who.role) : 'hero') {
    const words = typeof line !== 'string' ? line : this.pick(line, voice), i = this.now.findIndex((s) => s.who === who)
    if (i >= 0) this.now.splice(i, 1)
    else if (this.now.length >= AT_ONCE) {
      if (!first) return
      this.now.shift()
    }
    const speech: Speech = { who, line: words, voice, lift, time: typeof line === 'string' ? -(breath[line] ?? 0) : 0, lasts: 1.7 + words[0].length * 0.055 }
    this.now.push(speech)
    return speech
  }
  clear() {
    this.now.length = 0
    this.before.clear()
    this.mine = this.theirs = null
  }

  /** Somebody in front of the player who has time for a chat. */
  near(player: Target): Person | undefined {
    if (!player.onFoot || player.down || this.mine) return
    let best: Person | undefined, gap = NEAR
    for (const who of this.folk.all()) {
      const far = distance(who, player)
      if ((who.mood !== 'stroll' && who.mood !== 'post') || (this.met.get(who) ?? 0) > 2 || far > gap || Math.abs(angle(bearing(player, who), player.heading)) > 1.1) continue
      best = who
      gap = far
    }
    return best
  }
  /** The player and somebody talk. The third time they have had enough. */
  chat(who: Person, player: Speaker, district: string) {
    const times = this.met.get(who) ?? 0, voice = voiceOf(who.as, who.role), scene = this.choose((s) => s.voices[0] === voice && (times > 1 ? s.kind === 'bye' : s.kind === 'chat' && (!s.district || s.district === district) && this.suits(s.when, who))) ?? this.choose((s) => s.kind === 'chat' && s.voices[0] === voice && s.when === 'any' && !s.district)
    if (!scene) return
    this.met.set(who, times + 1)
    this.mine = { scene, cast: { hero: player, [voice]: who }, turn: 0, gap: 0 }
    this.folk.set(who, 'chat', 60)
  }
  /** Two people next to each other, or one alone with a phone, close enough for the player to hear. */
  private overhear(player: Target): Play | undefined {
    const idle = [...this.folk.all()].filter((w) => (w.mood === 'stroll' || w.mood === 'post') && w !== this.mine?.cast[voiceOf(w.as, w.role)] && w.role !== 'officer' && distance(w, player) < OVERHEARD && distance(w, player) > 1.5).sort(() => Math.random() - 0.5)
    const pairs = idle.flatMap((a) => idle.flatMap((b) => (a !== b && (b.mate === a || (a.post && b.post && distance(a, b) < 3.2)) ? [[a, b] as const] : [])))
    for (const [a, b] of Math.random() < 0.78 ? pairs : []) {
      const [va, vb] = [a, b].map((w) => voiceOf(w.as, w.role)), scene = va !== vb && this.choose((s) => s.kind === 'pair' && s.voices.includes(va) && s.voices.includes(vb) && this.suits(s.when, a) && (!s.cart || s.cart === 'any' || s.cart === a.post?.cart), FORGOTTEN)
      if (!scene) continue
      for (const [who, other] of [[a, b], [b, a]]) { this.folk.set(who, 'chat', 60); who.beside = other }
      return { scene, cast: { [va]: a, [vb]: b }, turn: 0, gap: 0.6 }
    }
    const caller = idle.find((w) => !w.post?.cart && !w.mate && !this.phoned.has(w) && !idle.some((o) => o.mate === w)), voice = caller && voiceOf(caller.as, caller.role), scene = caller && this.choose((s) => s.kind === 'phone' && s.voices[0] === voice && this.suits(s.when, caller), FORGOTTEN)
    if (!scene) return
    this.phoned.add(caller)
    this.folk.set(caller, 'chat', 60)
    caller.beside = 'phone'
    caller.act = { phone: true }
    return { scene, cast: { [voice!]: caller }, turn: 0, gap: 1.2 }
  }
  /** The next turn, when it is time. False once it is over. */
  private play(play: Play, dt: number, player: Point): boolean {
    const { scene, cast } = play, others = scene.voices.map((v) => cast[v] as Person)
    if (others.some((who) => who.mood !== 'chat' || distance(who, player) > EARSHOT)) return this.part(play)
    if (play.spoken) {
      const { spoken } = play
      if (this.now.includes(spoken) && spoken.time < spoken.lasts - 0.3) return true
      const i = this.now.indexOf(spoken)
      if (i >= 0) this.now.splice(i, 1) // their bubbles would overlap
      for (const who of others) if (who.beside !== 'phone') who.act = undefined
      play.spoken = undefined
      play.turn++
      play.gap = scene.kind === 'phone' ? 1.2 + Math.random() * 1.8 : 0.05 + Math.random() * 0.4
    }
    const turn = scene.turns[play.turn]
    if (!turn) return this.part(play)
    if ((play.gap -= dt) > 0) return true
    const who = cast[turn.by]!, mine = play === this.mine
    play.spoken = this.say(who, turn.line, 'as' in who ? this.lift(who) : 2, mine, turn.by)
    if (!play.spoken) play.gap = 0.5 // others are louder
    else if ('as' in who && who.beside !== 'phone') who.act = { talk: true }
    return true
  }
  private part({ scene, cast, spoken }: Play) {
    for (const v of scene.voices) { const who = cast[v] as Person; if (who.mood === 'chat') who.lasts = who.time + 0.5 }
    const i = spoken ? this.now.indexOf(spoken) : -1
    if (i >= 0) this.now.splice(i, 1)
    return false
  }

  update(dt: number, player: Target & Speaker, seen: boolean) {
    for (let i = this.now.length - 1; i >= 0; i--) {
      const s = this.now[i]
      if ((s.time += dt) > s.lasts || distance(s.who, player) > EARSHOT * 1.4) this.now.splice(i, 1)
    }
    if (this.mine && !this.play(this.mine, dt, player)) this.mine = null
    if (this.theirs) {
      if (!this.play(this.theirs, dt, player)) { this.theirs = null; this.quiet = 2 + Math.random() * 6 }
    } else if (!this.mine && !seen && player.speed < 5 && (this.quiet -= dt) < 0) {
      this.quiet = 1.5 // look around again soon
      this.theirs = this.overhear(player) ?? null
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
