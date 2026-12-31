import index from '../sounds/index.json'
import { Beat } from './Beat'
import { Crate } from './Crate'
import { Engine, glide, Rotor } from './Engine'
import { hasDoors, type Kind } from './Handling'
import type { Music } from './Party'
import type { Speech } from './Talk'
import { recording, type Voice } from './voices'

type Take = keyof typeof index.takes
type Tune = 'click' | 'swing' | 'cash' | 'pass' | 'fail' | 'tick' | 'go'
export type Noise = Take | Tune
interface Spot { x: number; z: number }
interface Running extends Spot { id: number; kind: Kind; speed: number }
export interface Scene {
  car: { kind: Kind; speed: number; sliding?: boolean; /** From 0 to 1. */ rotor?: number } | null
  /** Metres above the city: the higher, the less one hears of it. */
  up?: number
  /** How hard it rains, 0 to 1, and whether it drums on something overhead. */
  rain?: number
  roofed?: boolean
  throttle: number
  /** Whose horn is heard, and where, unless it is the player's own. */
  horn: { kind: Kind; at?: Spot } | null
  /** How close the nearest siren is, 0 to 1. */
  siren: number
  coastal: boolean
  /** Where the camera is and which way it looks. */
  ear: Spot & { heading: number }
  others: readonly Running[]
  /** Who is speaking, and what will be said next. */
  talk?: { readonly now: readonly Speech[]; readonly next?: Pick<Speech, 'voice' | 'line'> | null }
  /** A party within earshot. */
  music?: Music | null
}
/** Somebody speaking: a recording, once it is here, and how it gets from them to the ear. */
interface Mouth { tape?: AudioBuffer; source?: AudioBufferSourceNode; shape: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode }

const files = import.meta.glob<string>('../sounds/*.mp3', { query: '?url', import: 'default', eager: true })
const spoken = import.meta.glob<string>('../voices/*.mp3', { query: '?url', import: 'default', eager: true })
export const has = (voice: Voice, words: string) => `../voices/${recording(voice, words)}.mp3` in spoken
const AROUND = 8, HEARD = 75 // other engines, and metres
const KEPT = 24 // spoken lines in memory: decoded, all of them would take 200 MB
const LATE = 2.5 // seconds after which a line no longer fits what happened
/** How loud each take is, how much one may differ from the next, and at how many metres it is half as loud. */
const mixed: Record<Take, [volume: number, vary: number, reach?: number]> = {
  crash: [0.95, 0.12, 16], bump: [0.6, 0.15, 14], glass: [0.4, 0.1, 14], shot: [1, 0.05, 28], reload: [0.4, 0.02], boom: [1.4, 0.08, 45], door: [0.5, 0.06], open: [0.35, 0.06],
  punch: [0.7, 0.12], step: [0.13, 0.12], man: [0.65, 0.07], woman: [0.55, 0.06], gasp: [0.4, 0.06], hurt: [0.55, 0.08],
  bark: [0.5, 0.07, 11], crow: [0.3, 0.08, 13], kottu: [0.42, 0.05, 6],
}
const voices: Take[] = ['man', 'woman', 'gasp']
/** What one hears over the loudest music, wherever it happens. */
const alarming: Take[] = ['shot', 'boom', 'man', 'woman', 'gasp', 'hurt']

/** Everything there is to hear. Works on an offline context too, which is how tester/sound.mjs listens to it. */
export class Mixer {
  private readonly out: GainNode
  /** The street and the weather: all that steps back while music fills the place. Whoever speaks, shoots or crashes goes straight to `out`. */
  private readonly street: GainNode
  /** What the player drives, and who is after them: it only gets quieter. */
  private readonly own: GainNode
  private focus = 0
  private readonly tapes = new Map<string, AudioBuffer>()
  private readonly rings: Record<string, { gain: GainNode; source: AudioBufferSourceNode }> = {}
  private readonly noise: AudioBuffer
  private readonly wind: GainNode
  private readonly rain: { hiss: GainNode; body: GainNode; drum: GainNode }
  /** Every engine is here. One built any sooner would miss some of its tapes for good. */
  private ready = false
  private mine?: Engine | Rotor
  private readonly around = new Map<number, Engine>()
  private readonly last: Partial<Record<Take, number>> = {}
  private cries: number[] = []
  private ear: Scene['ear'] = { x: 0, z: 0, heading: 0 }
  private readonly mouths = new Map<Speech, Mouth>()
  private readonly words = new Map<string, Promise<AudioBuffer | undefined>>()
  constructor(private readonly ctx: AudioContext | OfflineAudioContext) {
    this.out = new GainNode(ctx, { gain: 0 })
    this.out.connect(new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 5, attack: 0.004, release: 0.18 })).connect(ctx.destination)
    this.street = new GainNode(ctx, { gain: 1 })
    this.street.connect(this.out)
    this.own = new GainNode(ctx, { gain: 1 })
    this.own.connect(this.out)
    this.noise = new AudioBuffer({ length: ctx.sampleRate * 2, sampleRate: ctx.sampleRate })
    const samples = this.noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    this.wind = new GainNode(ctx, { gain: 0 })
    const source = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true })
    source.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 480, Q: 0.6 })).connect(this.wind).connect(this.own)
    source.start()
    const pour = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true, playbackRate: 0.83 }), band = (type: BiquadFilterType, frequency: number, Q: number) => {
      const gain = new GainNode(ctx, { gain: 0 })
      pour.connect(new BiquadFilterNode(ctx, { type, frequency, Q })).connect(gain).connect(this.street)
      return gain
    }
    this.rain = { hiss: band('highpass', 3200, 0.4), body: band('bandpass', 900, 0.45), drum: band('bandpass', 240, 0.9) }
    pour.start()
  }
  /** Engines first, so that driving off is never silent for long. */
  async load() {
    const fetched = (names: string[]) => {
      const next = async () => {
        for (let path; (path = names.shift()); ) {
          const tape = await fetch(files[path]).then((r) => r.arrayBuffer()).then((b) => this.ctx.decodeAudioData(b))
          this.tapes.set(path.slice(path.lastIndexOf('/') + 1, -4), tape)
        }
      }
      return Promise.all(Array.from({ length: 8 }, next))
    }
    const names = Object.keys(files), engine = (name: string) => /-(on|off)-/.test(name)
    await fetched(names.filter(engine))
    this.ready = true
    await fetched(names.filter((name) => !engine(name)))
    for (const [name, seconds] of Object.entries(index.rings)) {
      const source = new AudioBufferSourceNode(this.ctx, { buffer: this.tapes.get(name), loop: true, loopStart: index.edge, loopEnd: index.edge + seconds }), gain = new GainNode(this.ctx, { gain: 0 })
      source.connect(gain).connect(name === 'siren' || name === 'skid' ? this.own : this.street)
      source.start(0, index.edge)
      this.rings[name] = { gain, source }
    }
  }
  private ring(name: keyof typeof index.rings, volume: number, over = 0.06, rate = 1) {
    const ring = this.rings[name]
    if (!ring) return
    glide(ring.gain.gain, volume, this.ctx.currentTime, over)
    glide(ring.source.playbackRate, rate, this.ctx.currentTime)
  }
  private engine(kind: Exclude<Kind, 'helicopter'>, both: boolean) {
    return new Engine(this.ctx, both ? this.own : this.street, kind, (name) => this.tapes.get(name), both)
  }
  /** How something over there sounds from here. */
  private hear(at: Spot, reach = 9) {
    const dx = at.x - this.ear.x, dz = at.z - this.ear.z, far = Math.hypot(dx, dz), side = dx * Math.cos(this.ear.heading) + dz * Math.sin(this.ear.heading)
    return { far, volume: 1 / (1 + (far / reach) ** 1.7), pan: (0.85 * side) / Math.max(5, far) }
  }

  /** The recording of a line, fetched when it is first needed. */
  private said({ voice, line }: Pick<Speech, 'voice' | 'line'>) {
    const name = recording(voice, line[0]), url = spoken[`../voices/${name}.mp3`], tape = this.words.get(name) ?? (url ? fetch(url).then((r) => r.arrayBuffer()).then((b) => this.ctx.decodeAudioData(b)).catch(() => void this.words.delete(name)) : Promise.resolve(undefined))
    this.words.delete(name)
    this.words.set(name, tape) // the last one used is the last to go
    if (this.words.size > KEPT) this.words.delete(this.words.keys().next().value!)
    return tape
  }
  /** Everybody's voice comes from where they are, and stops when they do. */
  private speak({ now, next }: NonNullable<Scene['talk']>) {
    if (next) void this.said(next)
    const t = this.ctx.currentTime
    for (const [speech, mouth] of this.mouths) {
      if (now.includes(speech)) continue
      glide(mouth.gain.gain, 0, t, 0.04)
      mouth.source?.stop(t + 0.25)
      this.mouths.delete(speech)
    }
    for (const speech of now) {
      let mouth = this.mouths.get(speech)
      if (!mouth) {
        const fresh: Mouth = (mouth = { shape: new BiquadFilterNode(this.ctx, { type: 'lowpass', Q: 0.3 }), gain: new GainNode(this.ctx, { gain: 0 }), pan: new StereoPannerNode(this.ctx) })
        fresh.shape.connect(fresh.gain).connect(fresh.pan).connect(this.out)
        this.mouths.set(speech, fresh)
        void this.said(speech).then((tape) => { if (tape && speech.time < LATE) fresh.tape = tape; else speech.heard = false })
      }
      const { far, volume, pan } = this.hear(speech.who, 10), { tape } = mouth
      glide(mouth.gain.gain, 1.15 * volume * (far > 5 ? 1 - 0.8 * this.focus : 1), t, 0.03) // amid the music one hears only who is close
      glide(mouth.pan.pan, pan, t)
      glide(mouth.shape.frequency, 17000 / (1 + far / 14), t)
      if (!tape || speech.time < 0) continue
      speech.heard = true
      if (mouth.source) continue
      mouth.source = new AudioBufferSourceNode(this.ctx, { buffer: tape })
      mouth.source.connect(mouth.shape)
      mouth.source.start()
      speech.lasts = speech.time + tape.duration + 0.35
    }
  }

  update(dt: number, scene: Scene, volume: number) {
    const { car, throttle, horn, siren, coastal, up = 0 } = scene, others = scene.others.filter((c) => c.kind !== 'helicopter'), quiet = 1 / (1 + (up / 60) ** 1.5), now = this.ctx.currentTime, pace = car ? Math.abs(car.speed) : 0
    this.ear = scene.ear
    if (scene.talk) this.speak(scene.talk)
    const hush = [...this.mouths.values()].some((m) => m.source) ? 0.55 : 1 // the street steps back while somebody talks
    glide(this.out.gain, volume, now, 0.05)
    this.focus = scene.music?.focus ?? 0
    const hold = scene.music?.hold ?? 0
    glide(this.street.gain, 1 - hold, now, 0.5)
    glide(this.own.gain, 1 - 0.75 * hold, now, 0.5)
    if (this.mine && this.mine.kind !== car?.kind) {
      this.mine.stop()
      this.mine = undefined
    }
    if (car?.kind === 'helicopter') {
      const rotor = (this.mine ??= new Rotor(this.ctx, this.own)) as Rotor
      rotor.run(dt, car.rotor ?? 0, Math.abs(throttle))
    } else if (car && this.ready) (this.mine ??= this.engine(car.kind, true) as Engine | Rotor).run(dt, car.speed, Math.abs(throttle))

    // Whoever is heard already goes first, or two cars at the edge would keep swapping places.
    const rank = (o: { c: Running; far: number }) => (this.around.has(o.c.id) ? o.far * 0.8 : o.far)
    const near = this.ready ? others.map((c) => ({ c, ...this.hear(c) })).filter((o) => o.far < HEARD).sort((a, b) => rank(a) - rank(b)).slice(0, AROUND) : []
    for (const [id, engine] of this.around)
      if (!near.some((o) => o.c.id === id && o.c.kind === engine.kind)) {
        engine.stop()
        this.around.delete(id)
      }
    for (const { c, far, volume, pan } of near) {
      let engine = this.around.get(c.id)
      if (!engine) this.around.set(c.id, (engine = this.engine(c.kind as Engine['kind'], false)))
      engine.run(dt, c.speed, c.speed > 1 ? 0.45 : 0, volume * 0.75, pan, far)
    }

    const toot = !horn ? '' : horn.kind === 'ctb-bus' ? 'horn-bus' : hasDoors(horn.kind) ? 'horn-car' : 'horn-tuktuk'
    for (const name of ['horn-bus', 'horn-car', 'horn-tuktuk'] as const) this.ring(name, name === toot ? 0.5 * (horn!.at ? this.hear(horn!.at, 14).volume : 1) : 0, 0.012)
    this.ring('skid', car?.sliding && pace > 3 ? Math.min(0.5, 0.2 + pace * 0.02) : 0, 0.06, 0.85 + Math.min(0.3, pace * 0.012))
    this.ring('siren', siren * siren * 0.4)
    this.ring('coast', coastal ? 0.55 * quiet * hush : 0, 0.5)
    this.ring('street', (coastal ? 0.16 : 0.4) * quiet * hush, 0.5)
    const rain = (scene.rain ?? 0) * Math.max(0.3, quiet), roofed = scene.roofed ? 1 : 0
    glide(this.rain.hiss.gain, rain * (0.085 - 0.05 * roofed), now, 0.3)
    glide(this.rain.body.gain, rain * (0.16 - 0.04 * roofed), now, 0.3)
    glide(this.rain.drum.gain, rain * 0.4 * roofed, now, 0.2)
    glide(this.wind.gain, Math.min(0.12, pace * pace * 0.00014), now)
  }
  /** Thunder, `metres` away: close by it cracks first, from far it only rolls. */
  thunder(metres: number) {
    const t = this.ctx.currentTime + Math.min(5, metres / 343), near = Math.max(0, 1 - metres / 1200), shape = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 260 + 1500 * near, Q: 0.4 }), gain = new GainNode(this.ctx, { gain: 0 }), source = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true, playbackRate: 0.5 }), long = 4.5 + Math.random() * 2.5
    shape.frequency.setTargetAtTime(110, t + 0.15, 0.6)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.5 + 0.7 * near, t + 0.03 + 0.5 * (1 - near))
    for (let at = 0.5; at < long - 1; at += 0.35 + Math.random() * 0.5) gain.gain.linearRampToValueAtTime((0.25 + Math.random() * 0.6) * (1 - at / long), t + at + 0.4)
    gain.gain.linearRampToValueAtTime(0, t + long)
    source.connect(shape).connect(gain).connect(this.out)
    source.start(t, Math.random())
    source.stop(t + long + 0.1)
  }
  hush() { glide(this.out.gain, 0, this.ctx.currentTime, 0.05) }

  /** One take of a recording. Never the same one twice in a row, and never at quite the same pitch. */
  private take(name: Take, volume: number, at?: Spot, delay = 0) {
    const [loud, vary, reach] = mixed[name], count = index.takes[name], now = this.ctx.currentTime
    if (voices.includes(name)) {
      // A crowd that screams in step sounds like one person with an echo.
      this.cries = this.cries.filter((t) => t > now - 1.6)
      if (this.cries.length >= 4) return
      delay += this.cries.length * 0.13 + Math.random() * 0.12
      this.cries.push(now)
    }
    let n = Math.floor(Math.random() * count)
    if (count > 1 && n === this.last[name]) n = (n + 1) % count
    this.last[name] = n
    const buffer = this.tapes.get(`${name}-${n}`)
    if (!buffer) return
    // An MP3 starts with a moment of silence that some browsers keep.
    const first = buffer.getChannelData(0).findIndex((v) => Math.abs(v) > 0.015) / buffer.sampleRate
    const heard = at && this.hear(at, reach), source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: 1 + (Math.random() * 2 - 1) * vary })
    source
      .connect(new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 17000 / (1 + (heard?.far ?? 0) / 14), Q: 0.3 }))
      .connect(new GainNode(this.ctx, { gain: loud * volume * (heard?.volume ?? 1) * (heard && heard.far > 6 && !alarming.includes(name) ? 1 - this.focus : 1) }))
      .connect(new StereoPannerNode(this.ctx, { pan: heard?.pan ?? 0 }))
      .connect(this.out)
    source.start(now + delay, Math.max(0, first - 0.002))
  }
  /** `at` is where it happens; without it, it is the player's own. */
  play(noise: Noise, volume = 1, at?: Spot, delay = 0) {
    if (noise === 'crash') {
      // Steel first, then the body, then what falls off.
      this.take('bump', Math.min(1, 0.4 + volume), at)
      if (volume > 0.4) this.take('crash', volume, at)
      if (volume > 0.65) this.take('glass', volume, at, 0.05)
    } else if (noise in mixed) this.take(noise as Take, volume, at, delay)
    else this.tunes[noise as Tune](volume)
  }

  private burst(volume: number, seconds: number, from: number, to: number) {
    const t = this.ctx.currentTime, shape = new BiquadFilterNode(this.ctx, { type: 'bandpass' }), gain = new GainNode(this.ctx), source = new AudioBufferSourceNode(this.ctx, { buffer: this.noise })
    shape.frequency.setValueAtTime(from, t)
    shape.frequency.exponentialRampToValueAtTime(to, t + seconds)
    gain.gain.setValueAtTime(volume, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds)
    source.connect(shape).connect(gain).connect(this.out)
    source.start(t, Math.random(), seconds)
  }
  private note(type: OscillatorType, volume: number, hz: number, seconds: number, delay = 0) {
    const t = this.ctx.currentTime + delay, osc = new OscillatorNode(this.ctx, { type, frequency: hz }), gain = new GainNode(this.ctx, { gain: 0.0001 })
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds)
    osc.connect(gain).connect(this.out)
    osc.start(t)
    osc.stop(t + seconds + 0.02)
  }
  /** What the game itself says, as opposed to the city: these are meant to be tones. */
  private readonly tunes: Record<Tune, (v: number) => void> = {
    click: (v) => this.note('square', 0.08 * v, 1500, 0.03),
    swing: (v) => this.burst(0.3 * v, 0.16, 500, 1400),
    cash: (v) => { this.note('triangle', 0.24 * v, 1320, 0.09); this.note('triangle', 0.28 * v, 1760, 0.22, 0.08) },
    pass: (v) => [523, 659, 784, 1047].forEach((hz, i) => { this.note('triangle', 0.3 * v, hz, 0.75, i * 0.13); this.note('sine', 0.2 * v, hz / 2, 0.9, i * 0.13) }),
    fail: (v) => [392, 330, 262].forEach((hz, i) => this.note('sawtooth', 0.12 * v, hz, 0.7, i * 0.2)),
    tick: (v) => this.note('square', 0.12 * v, 660, 0.14),
    go: (v) => this.note('square', 0.15 * v, 1320, 0.45),
  }
}

const tapes = import.meta.glob<string>('../sets/*.mp3', { query: '?url', import: 'default', eager: true })
/** Plays the sets of the parties, or what the player has put into the crate. They are long, so they stream instead of being decoded as a whole, and only once somebody is near. */
class Deck {
  private readonly tape = new Audio()
  private readonly shape: BiquadFilterNode
  private readonly gain: GainNode
  private readonly pan: StereoPannerNode
  /** What the big boxes add once one stands before them. */
  private readonly bass: BiquadFilterNode
  private set = ''
  private idle = 0
  /** Whether it plays the player's own. Nobody has written down where its beats are, so it listens for them. */
  private own = false
  private url = ''
  private beat = new Beat()
  private heard = 0
  /** What is louder or softer than the sets comes closer to them. */
  private readonly trim: GainNode
  private readonly ears: [low: AnalyserNode, all: AnalyserNode]
  private readonly heardLow = new Float32Array(8192)
  private readonly heardAll = new Float32Array(8192)
  constructor(private readonly ctx: AudioContext, private readonly crate: Crate) {
    this.tape.onended = () => { if (this.own) crate.next() }
    this.trim = new GainNode(ctx)
    this.ears = [new AnalyserNode(ctx, { fftSize: 8192 }), new AnalyserNode(ctx, { fftSize: 8192 })]
    this.shape = new BiquadFilterNode(ctx, { type: 'lowpass', Q: 0.4 })
    this.gain = new GainNode(ctx, { gain: 0 })
    this.pan = new StereoPannerNode(ctx)
    this.bass = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 110, gain: 0 })
    const source = ctx.createMediaElementSource(this.tape)
    source.connect(this.ears[1])
    source.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 150, Q: 0.5 })).connect(this.ears[0])
    source.connect(this.trim).connect(this.shape).connect(this.bass).connect(this.gain).connect(this.pan).connect(new DynamicsCompressorNode(ctx, { threshold: -8, ratio: 6 })).connect(ctx.destination)
    // Safari only plays later what a click has started once.
    this.tape.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
    this.play()
  }
  private play() { this.tape.play().catch(() => {}) }
  /** Which set runs, and how far it is. */
  get now() { return !this.own && this.rolls ? { set: this.set as Music['set'], time: this.tape.currentTime } : null }
  /** What the player's own music does right now. */
  get mine() { return this.own && this.rolls ? { beat: this.beat.beat, level: this.beat.level, drop: this.beat.drop, title: this.crate.title } : null }
  private get rolls() { return !!this.set && !this.tape.paused && !this.tape.seeking && this.tape.readyState > 2 }
  private listen() {
    const { ctx, beat, ears, heardLow, heardAll } = this, long = Math.min(8192, Math.round((ctx.currentTime - this.heard) * ctx.sampleRate))
    if (long <= 0) return
    this.heard = ctx.currentTime
    ears[0].getFloatTimeDomainData(heardLow)
    ears[1].getFloatTimeDomainData(heardAll)
    beat.push(heardLow.subarray(8192 - long), heardAll.subarray(8192 - long), ctx.sampleRate)
    if (beat.peak > 0.01) glide(this.trim.gain, Math.min(2, Math.max(0.4, 0.2 / beat.peak)), ctx.currentTime, 2)
  }
  update(dt: number, music: Music | null | undefined, ear: Scene['ear'], volume: number, spoken = false) {
    const { tape, ctx } = this, t = ctx.currentTime
    if (!music || !volume) {
      glide(this.gain.gain, 0, t, 0.2)
      if (this.set && (this.idle += dt) > 1.5) this.pause()
      return
    }
    this.idle = 0
    const { crate } = this, own = crate.files.length > 0, file = crate.files[crate.at.n], set = own ? `${crate.at.n} ${file.name} ${file.lastModified}` : music.set
    if (this.set !== set) {
      const { time } = own ? crate.at : music
      this.set = set
      this.own = own
      URL.revokeObjectURL(this.url)
      tape.src = this.url = own ? URL.createObjectURL(file) : tapes[`../sets/${music.set}.mp3`]
      tape.loop = !own || crate.files.length === 1
      tape.addEventListener('loadedmetadata', () => { if (this.set === set) tape.currentTime = time }, { once: true })
      if (own) this.beat = new Beat()
      else glide(this.trim.gain, 1, t)
    }
    if (tape.paused) {
      if (!own && tape.readyState > 0 && Math.abs(tape.currentTime - music.time) > 1) tape.currentTime = music.time
      this.play()
    }
    if (own && this.rolls) { crate.at.time = tape.currentTime; this.listen() }
    const dx = music.at.x - ear.x, dz = music.at.z - ear.z, far = Math.hypot(dx, dz), side = dx * Math.cos(ear.heading) + dz * Math.sin(ear.heading)
    // On the dance floor there is nothing but the music: louder, clear, deep and all around. It makes room for who speaks to the player.
    const { focus } = music
    glide(this.gain.gain, (0.5 + 0.42 * focus) * (spoken ? 0.55 : 1) * volume * music.volume, t, focus ? 0.35 : 0.12)
    glide(this.shape.frequency, music.clear + (20000 - music.clear) * focus, t, 0.3)
    glide(this.bass.gain, 4 * focus, t, 0.4)
    glide(this.pan.pan, ((0.6 * side) / Math.max(25, far)) * (1 - focus), t, 0.2)
  }
  pause() {
    if (this.tape.paused) return
    this.tape.pause()
    if (this.own && this.crate.files.length) this.crate.save()
  }
}

/** Browsers stay silent until the first click or key, so nothing is even downloaded before that. */
export class Sound {
  muted = false
  volume = 0.8
  /** Whether people speak aloud. */
  voices = true
  private ctx?: AudioContext
  private mixer?: Mixer
  private deck?: Deck
  /** What the player wants to hear at the parties. */
  readonly crate = new Crate()
  private then = 0
  constructor() {
    const start = () => {
      if (!window.AudioContext) return
      if (!this.ctx) {
        this.ctx = new AudioContext()
        this.mixer = new Mixer(this.ctx)
        this.deck = new Deck(this.ctx, this.crate)
        this.mixer.load().catch((e) => console.warn('No sound', e))
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume()
    }
    addEventListener('pointerdown', start)
    addEventListener('keydown', start)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.deck?.pause(); void this.ctx?.suspend() }
      else if (this.ctx) start()
    })
  }
  /** Nobody is heard. */
  get silent() { return !this.ctx || this.muted || !this.volume || !this.voices }
  update(scene: Scene) {
    const { silent } = this
    if (silent) for (const speech of scene.talk?.now ?? []) speech.heard = false
    if (!this.ctx) return
    const now = this.ctx.currentTime
    this.mixer!.update(Math.min(0.1, now - this.then), silent ? { ...scene, talk: { now: [] } } : scene, this.muted ? 0 : this.volume)
    this.deck!.update(Math.min(0.1, now - this.then), scene.music, scene.ear, this.muted ? 0 : this.volume, !silent && !!scene.talk?.now.some(({ who, heard }) => heard && Math.hypot(who.x - scene.ear.x, who.z - scene.ear.z) < 9))
    this.then = now
  }
  thunder(metres: number) { if (!this.muted) this.mixer?.thunder(metres) }
  /** Quiet while the game waits. */
  hush() { this.mixer?.hush(); this.deck?.pause() }
  /** The set that is playing and how far it is, once it really plays. */
  get set() { return this.ctx?.state === 'running' ? this.deck?.now ?? null : null }
  /** The player's own music, once it really plays: how many beats it is in, how full it is and whether it drops. */
  get mine() { return this.ctx?.state === 'running' ? this.deck?.mine ?? null : null }
  play(noise: Noise, volume = 1, at?: Spot, delay = 0) {
    if (!this.muted && volume > 0.02) this.mixer?.play(noise, Math.min(1.4, volume), at, delay)
  }
}
