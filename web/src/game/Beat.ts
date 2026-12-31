/** Listens to music it knows nothing about and finds its beat, how full it is and when it drops: what lights and dancers need. */
const HZ = 200, KEPT = 12 * HZ // hops a second, and how many of them are remembered
const SLOWEST = 88, FASTEST = 176, USUAL = 122
const LAG = 0.04 // seconds from a kick to its loudest rise down here
const FAITH = 1.35
const CLICK = 2

export class Beat {
  /** Beats since it began to listen, without jumps. */
  beat = 0
  bpm = USUAL
  /** From 0 to 1, where 1 is as full as this music gets. */
  level = 0
  /** 1 as it drops, then down to 0 within four bars. */
  drop = 0
  /** How loud it is at its fullest, as a root mean square. */
  peak = 0
  /** Whether it is sure of the beat. */
  sure = false
  private readonly hits = new Float32Array(KEPT)
  private readonly past = new Float32Array(6)
  private readonly wide = new Float32Array(6)
  private hop = 0
  private filled = 0
  private low = 0
  private all = 0
  private owed = 0
  private lowPeak = 1e-4
  private allPeak = 1e-4
  private now = 0
  private before = 0
  private full = 1e-4
  private lost = 0
  /** For how many seconds the kicks have been where it says, and for how many somewhere else. */
  private held = 0
  private doubt = 0
  /** Hops a second, exactly. */
  private pace = HZ

  /** The samples since the last call: only what is below 150 Hz, and everything. */
  push(low: Float32Array, all: Float32Array, rate: number) {
    const long = Math.round(rate / HZ), step = low.length / rate, pay = this.owed * Math.min(1, step * 5)
    this.pace = rate / long
    this.beat += (step * this.bpm) / 60 + pay
    this.owed -= pay
    this.drop = Math.max(0, this.drop - (step * this.bpm) / 60 / 16)
    for (let i = 0; i < low.length; i++) {
      this.low += low[i] * low[i]
      this.all += all[i] * all[i]
      if (++this.filled < long) continue
      this.listen(Math.sqrt(this.low / long), Math.sqrt(this.all / long))
      this.filled = this.low = this.all = 0
    }
  }
  private listen(low: number, all: number) {
    const { past, wide, hits, hop } = this
    this.lowPeak = Math.max(low, this.lowPeak * 0.9999, 1e-4)
    this.allPeak = Math.max(all, this.allPeak * 0.9999, 1e-4)
    // Louder than 30 ms ago. A kick is so all the way up, a bass note between two kicks only down here.
    hits[hop % KEPT] = Math.max(0, low - past[hop % 6]) / this.lowPeak + (CLICK * Math.max(0, all - wide[hop % 6])) / this.allPeak
    past[hop % 6] = low
    wide[hop % 6] = all
    this.hop++
    // Two seconds say how full it is, the eight before them whether that is new.
    const both = low * 1.2 + all * 0.5
    this.now += (both - this.now) / HZ
    this.full = Math.max(this.now, this.full * 0.99996)
    this.peak = Math.max(this.peak * 0.99997, this.peak + (all - this.peak) / (2 * HZ))
    const share = Math.min(1, this.now / this.full / 0.9)
    this.level = share
    if (share - this.before > 0.3 && this.hop > 4 * HZ) { this.drop = Math.min(1, (share - this.before) * 2); this.before = share }
    this.before += (share - this.before) / (5 * HZ)
    if (this.hop % HZ === 0 && this.hop >= 4 * HZ) this.find()
  }
  /** Lays a grid over the last twelve seconds and takes the one that meets the most kicks. */
  private find() {
    const { hits, hop, pace } = this, count = Math.min(hop, KEPT), wide = !this.sure || this.lost > 7
    const soft = new Float32Array(count)
    let mean = 0
    for (let i = 0; i < count; i++) {
      const at = (back: number) => (i + back < 0 || i + back >= count ? 0 : hits[(hop - count + i + back) % KEPT])
      soft[i] = at(0) + 0.7 * (at(-1) + at(1)) + 0.3 * (at(-2) + at(2))
      mean += soft[i] / count
    }
    if (mean < 1e-5) return
    const from = wide ? SLOWEST : this.bpm * 0.985, to = wide ? FASTEST : this.bpm * 1.015
    // Bass between the beats can hit as hard as a kick, so once it is sure it takes more to change its mind.
    const ahead = (this.beat + this.owed) % 1
    let best = 0, score = 0, tempo = 0, last = 0
    const lay = (bpm: number, back: number, faith: number) => {
      const period = (60 / bpm) * pace, away = back / period + LAG * bpm / 60 - ahead
      let sum = 0, n = 0
      for (let i = count - 1 - back; i >= 0; i -= period) { sum += soft[Math.round(i)]; n++ }
      const plain = (sum / n) * Math.exp(-(((bpm - USUAL) / 45) ** 2)), liked = plain * (Math.abs(away - Math.round(away)) < 0.15 ? faith : 1)
      if (liked > score) { score = liked; best = plain; tempo = bpm; last = back }
    }
    for (let bpm = from; bpm <= to; bpm += 0.25) for (let back = 0; back < (60 / bpm) * pace; back += 2) lay(bpm, back, this.sure ? FAITH : 1)
    const [near, spot] = [tempo, last]
    for (let bpm = near - 0.25; bpm <= near + 0.25; bpm += 0.05) for (let back = Math.max(0, spot - 3); back <= spot + 3; back++) lay(bpm, back, this.sure ? FAITH : 1)
    if (best / mean < 2.6) { this.lost++; return } // nothing to dance to right now: keep time
    this.lost = 0
    const off = (last / pace + LAG) * tempo / 60 - ahead, err = off - Math.round(off)
    if (this.sure && Math.abs(err) > 0.2) { if (++this.doubt < Math.min(60, 4 + this.held / 2)) return } // a break, or bass between the beats: music does not shift by half a beat
    else this.held++
    if (this.doubt && Math.abs(err) > 0.2) this.held = 0
    this.doubt = 0
    this.bpm = this.sure ? this.bpm + (tempo - this.bpm) * Math.max(0.02, 1 / (2 + this.held)) : tempo
    this.owed += this.sure ? err * 0.5 : err
    this.sure = true
  }
}
