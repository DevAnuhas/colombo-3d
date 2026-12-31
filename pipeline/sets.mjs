/**
 * Tracks -> web/src/sets, the DJ sets of the parties. Needs ffmpeg. Downloads land in data/sets, which is ignored by Git.
 *
 * Every track is brought to the tempo of the set the way a turntable does it, where pitch follows speed. Two tracks overlap for 16 bars
 * (`mix`), and the bass changes over in the middle. The lights and the crowd follow `bars` in index.json: how loud each bar is, 0 to 9.
 *
 * sets.json lists the tracks: `bpm` as recorded, `beat` the second of the first one, `shift` in beats if a bar starts later, `from` and `to` in bars.
 * To put in the recording of a real DJ, with their permission: save it in data/sets and make it the only track, with its file name as `file`.
 *
 * Only music that may be passed on and changed: CC0 and CC BY, never NC or ND. Everybody is credited in web/public/credits.html; keep that in step.
 *
 * `pnpm sets` makes all of them, `pnpm sets yard` only that one.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url)), raw = root + 'data/sets/', out = root + 'web/src/sets/', R = 44100
const plans = JSON.parse(readFileSync(root + 'pipeline/sets.json', 'utf8')), index = JSON.parse(readFileSync(out + 'index.json', 'utf8')), names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(plans)
mkdirSync(raw, { recursive: true })
for (const { tracks } of names.map((n) => plans[n])) for (const { file } of tracks) if (file.startsWith('https:') && !existsSync(raw + basename(file))) {
  const r = await fetch(file, { headers: { referer: new URL('/', file).href } }) // without it one gets their home page
  if (!r.ok || !/audio|octet/.test(r.headers.get('content-type'))) throw Error(`${r.status}, not music: ${file}`)
  writeFileSync(raw + basename(file), Buffer.from(await r.arrayBuffer()))
}

function mix(name) {
  const { bpm, tracks } = plans[name], BAR = Math.round((240 / bpm) * R)
  const decode = ({ file, bpm: own }) => {
    const rate = Math.round(R * bpm / own), b = execFileSync('ffmpeg', ['-v', 'error', '-i', raw + basename(file), '-af', `aresample=${R},asetrate=${rate},aresample=${R}:resampler=swr:filter_size=64`, '-ac', '2', '-f', 'f32le', '-'], { maxBuffer: 2e9 })
    return new Float32Array(b.buffer, b.byteOffset, b.length >> 2)
  }
  // one-pole pairs, four in a row: what is below 170 Hz, the rest is what remains
  const split = (x) => {
    const low = new Float32Array(x.length), k = 1 - Math.exp(-2 * Math.PI * 170 / R)
    for (let c = 0; c < 2; c++) { const s = [0, 0]; for (let i = c; i < x.length; i += 2) { s[0] += k * (x[i] - s[0]); s[1] += k * (s[0] - s[1]); low[i] = s[1] } }
    return low
  }
  const parts = [], smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t) }
  let at = 0
  for (const [i, t] of tracks.entries()) {
    const x = decode(t), first = Math.round((t.beat * t.bpm / bpm + (t.shift ?? 0) * 60 / bpm) * R) + t.from * BAR, bars = t.to - t.from
    let e = 0, n = 0; for (let k = first * 2; k < Math.min(x.length, (first + bars * BAR) * 2); k += 7) { e += x[k] ** 2; n++ }
    const gain = 0.2 / Math.sqrt(e / n) * (t.gain ?? 1)
    parts.push({ x, low: split(x), first, bars, at, gain, mix: i ? tracks[i].mix ?? 16 : 0 })
    at += bars - (tracks[i + 1]?.mix ?? 16)
  }
  const last = parts.at(-1), total = (last.at + last.bars) * BAR, y = new Float32Array(total * 2)
  parts.forEach((p, i) => {
    const next = parts[i + 1], len = p.bars * BAR
    for (let k = 0; k < len; k++) {
      const s = (p.first + k) * 2; if (s < 0 || s + 1 >= p.x.length) continue
      const bar = k / BAR, inn = p.mix ? smooth(bar / (p.mix * 0.6)) : 1, end = next ? p.bars - next.mix : p.bars - 8, span = next ? next.mix : 8
      const outg = 1 - smooth((bar - end - span * 0.4) / (span * 0.6)), bass = (p.mix ? smooth((bar - p.mix / 2 + 0.25) * 4) : 1) * (1 - (next ? smooth((bar - end - span / 2 + 0.25) * 4) : smooth((bar - end) / span)))
      const o = (p.at * BAR + k) * 2
      for (let c = 0; c < 2; c++) { const low = p.low[s + c]; y[o + c] += p.gain * (low * bass + (p.x[s + c] - low) * inn * outg) }
    }
  })
  const bars = []
  { const lows = split(y), all = []; for (let b = 0; b < total / BAR; b++) { let l = 0, a = 0; for (let k = b * BAR * 2; k < (b + 1) * BAR * 2; k++) { l += lows[k] ** 2; a += y[k] ** 2 } all.push(Math.sqrt(l / BAR / 2) * 1.2 + Math.sqrt(a / BAR / 2) * 0.5) }
    const top = [...all].sort((a, b) => a - b)[Math.floor(all.length * 0.9)]; for (const v of all) bars.push(Math.min(9, Math.round((v / top) * 9))) }
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', `${R}`, '-ac', '2', '-i', '-', '-af', 'volume=0.95,alimiter=limit=0.7:attack=4:release=60:level=false', '-c:a', 'libmp3lame', '-b:a', '96k', '-ar', `${R}`, `${out}${name}.mp3`], { input: Buffer.from(y.buffer) })
  if (r.status) throw Error(String(r.stderr))
  index[name] = { bpm: 240 * R / BAR, seconds: +(total / R).toFixed(2), bars: bars.join(''), tracks: parts.map((p, i) => ({ at: +((p.at + p.mix / 2) * BAR / R).toFixed(1), title: tracks[i].title, by: tracks[i].by })) }
  console.log(`${name}: ${tracks.length} tracks, ${Math.round(index[name].seconds / 60)} minutes at ${bpm} BPM`)
}
names.forEach(mix)
writeFileSync(out + 'index.json', JSON.stringify(index))
