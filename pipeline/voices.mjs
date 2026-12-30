/**
 * The lines in web/src/game/lines.ts and script.json -> spoken Sinhala in web/src/voices, by Gemini text-to-speech. Needs ffmpeg and a key in
 * GEMINI_API_KEY. A recording is named after its words, so this only makes what is new or has changed, and removes what nobody
 * says any more. What Google sent stays in data/voices, which is ignored by Git, as do the ids of the voices of the cast.
 * The free tier allows ten requests a day, however long, so BATCH=20 asks for twenty lines at once, with pauses between them, and
 * cuts them apart. In much longer batches the pauses get as short as those within a line. With a paid key leave BATCH out.
 *
 * `pnpm voices` makes all of them, `pnpm voices --list` only counts, `pnpm voices --redo අයියෝ` makes lines with that word again.
 */
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { runnerImport } from 'vite'

const run = promisify(execFile), root = fileURLToPath(new URL('..', import.meta.url)), raw = root + 'data/voices/', out = root + 'web/src/voices/'
const MODEL = process.env.VOICE_MODEL ?? 'gemini-3.8-flash-lite-tts', API = 'https://generativelanguage.googleapis.com/v1beta/', AT_ONCE = 4, BATCH = Number(process.env.BATCH ?? 1)

/** The voices are designed from these words. Change them, delete data/voices/cast.json, and they are cast again. */
const cast = {
  hero: ['male', 'A Sinhala-speaking tuk-tuk driver in his mid 20s from Colombo, Sri Lanka. Warm, streetwise and likeable, medium pitch, natural everyday Sri Lankan Sinhala.'],
  officer: ['male', 'A Sri Lankan police constable in his 40s, native Sinhala speaker. Deep, firm, commanding voice, used to shouting over Colombo traffic.'],
  'man-0': ['male', 'A Sri Lankan office worker in his early 30s from Colombo, native Sinhala speaker. Lively, slightly high male voice, quick everyday speech.'],
  'man-1': ['male', 'A Sri Lankan shopkeeper in his late 50s from Pettah, Colombo, native Sinhala speaker. Gravelly, low, weathered voice, relaxed everyday speech.'],
  'woman-0': ['female', 'A young Sri Lankan woman in her early 20s from Colombo, native Sinhala speaker. Bright, clear, friendly voice, casual everyday speech.'],
  'woman-1': ['female', 'A Sri Lankan mother in her late 40s from Colombo, native Sinhala speaker. Warm, rounded, lower female voice, lively everyday speech.'],
}
/** How a topic is spoken. */
const styles = {
  dodge: 'startled and angry, shouting', hurt: 'in pain, crying out', fight: 'furious, threatening', flee: 'terrified, screaming while running', cower: 'terrified, begging, trembling', yield: 'frightened, pleading',
  call: 'urgent and scared, on the phone', jacked: 'outraged, shouting', crash: 'angry and upset, shouting', halt: 'shouting a loud command', hail: 'calling out loudly to somebody across the road', jolt: 'alarmed and annoyed',
  thanks: 'pleased and grateful', late: 'annoyed, grumbling', bail: 'nervous, in a hurry', kottu: 'cheerful street seller, loud', thambili: 'cheerful street seller', isso: 'cheerful street seller, calling out', dog: 'affectionate, playful, to a dog',
  rain: 'surprised, calling out', busy: 'friendly but in a hurry', chat: 'casual, friendly',
}

const load = async (path) => (await runnerImport(`${root}web/src/${path}`, { configFile: false, logLevel: 'error' })).module
const { lines, hire } = await load('game/lines.ts'), { scenes, people } = await load('game/conversations.ts'), { recording } = await load('game/voices.ts'), { stops } = await load('game/Jobs.ts')

/** Everything that is ever said: by whom, the words and how. */
const script = new Map()
const add = (voice, [words, , only], style) => { if (!only || !voice.startsWith('woman')) script.set(recording(voice, words), { voice, words, style }) }
for (const [topic, said] of Object.entries(lines)) for (const line of said)
  for (const voice of topic === 'halt' ? ['officer'] : topic === 'dog' ? ['hero'] : ['kottu', 'thambili', 'isso'].includes(topic) ? ['man-0', 'man-1'] : people) add(voice, line, styles[topic])
for (const { turns } of scenes) for (const { by, line, how } of turns) add(by, line, how)
stops.forEach(([name, , , to], i) => { for (const voice of people) add(voice, hire(i, to, name), styles.chat) })

const args = process.argv.slice(2), redo = args[0] === '--redo' ? args[1] : null
mkdirSync(raw, { recursive: true })
mkdirSync(out, { recursive: true })
for (const file of readdirSync(out)) if (!script.has(file.slice(0, -4))) rmSync(out + file)
// Phone calls and goodbyes first: they need one voice, so a day's worth of requests ends with whole scenes.
const alone = new Set(scenes.filter((s) => s.kind === 'phone' || s.kind === 'bye').flatMap((s) => s.turns.map((t) => recording(t.by, t.line[0]))))
const missing = [...script].sort(([a], [b]) => alone.has(b) - alone.has(a)).filter(([name, { words }]) => (redo ? words.includes(redo) : !existsSync(`${out}${name}.mp3`)))
console.log(`${script.size} recordings, ${missing.length} to make, ${missing.reduce((n, [, { words }]) => n + words.length, 0)} characters`)
writeFileSync(raw + 'script.json', JSON.stringify(Object.fromEntries(script), null, 1))
if (args[0] === '--list') process.exit()

const key = process.env.GEMINI_API_KEY?.trim()
if (missing.length && !key) throw new Error('Set GEMINI_API_KEY. Google AI Studio gives them out: https://aistudio.google.com/apikey')
const ask = async (path, body) => {
  for (let tries = 0; ; tries++) {
    const reply = await fetch(API + path, { method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(300_000) }).catch((e) => ({ status: 599, text: () => e.message }))
    if (reply.ok) return reply.json()
    const why = await reply.text(), wait = Number(/retry in ([\d.]+)s/i.exec(why)?.[1] ?? 4 * 2 ** tries)
    if (tries > 4 || wait > 70 || ![429, 499, 500, 502, 503, 504, 599].includes(reply.status)) throw new Error(`${reply.status} ${why.slice(0, 700)}`)
    await new Promise((done) => setTimeout(done, wait * 1000 + 500))
  }
}

const castFile = raw + 'cast.json', ids = existsSync(castFile) ? JSON.parse(readFileSync(castFile, 'utf8')) : {}
for (const voice of new Set(missing.map(([, { voice }]) => voice))) {
  if (ids[voice]) continue
  const [gender, input] = cast[voice], made = await ask('voices', { store: true, voice: { model: MODEL, type: 'prompted', display_name: `Colombo ${voice}`, gender, language_code: 'si-LK', prompted: { input } } })
  ids[voice] = made.id
  if (made.sample_audio?.data) writeFileSync(`${raw}cast-${voice}.wav`, Buffer.from(made.sample_audio.data, 'base64'))
  writeFileSync(castFile, JSON.stringify(ids, null, 1))
  console.log('cast', voice)
}
if (args[0] === '--cast') process.exit()

/** Seconds of quiet in a recording: when each starts and ends, and how long it all is. */
async function pauses(file) {
  const { stderr } = await run('ffmpeg', ['-i', file, '-af', 'silencedetect=noise=-40dB:d=0.14', '-f', 'null', '-'], { maxBuffer: 1 << 26 }), all = (what) => [...stderr.matchAll(new RegExp(what + ': ([\\d.-]+)', 'g'))].map((m) => Number(m[1]))
  const [, h, m, s] = /Duration: (\d+):(\d+):([\d.]+)/.exec(stderr), long = h * 3600 + m * 60 + Number(s), ends = all('silence_end')
  return { long, quiet: all('silence_start').map((from, i) => ({ from: Math.max(0, from), to: ends[i] ?? long })).filter((q) => q.from > 0.05 && q.to < long - 0.05) }
}
/** Which pauses are the ones between lines: the long ones, as long as every line then lasts about as long as its words would. */
function cut({ long, quiet }, jobs) {
  const need = jobs.map(([, { words }]) => 6 + words.length), pace = long / need.reduce((a, b) => a + b), knots = [{ from: 0, to: 0 }, ...quiet, { from: long, to: long }], last = knots.length - 1
  if (quiet.length < jobs.length - 1) throw new Error(`${jobs.length} lines, but only ${quiet.length} pauses`)
  let best = knots.map((_, i) => (i ? Infinity : 0))
  const back = jobs.map((_, j) => {
    const next = knots.map(() => Infinity), from = knots.map(() => -1)
    for (let b = j + 1; b <= last; b++) for (let a = j; a < b; a++) {
      const cost = best[a] + 1.5 * Math.log((knots[b].from - knots[a].to) / (need[j] * pace * 0.72)) ** 2 - (b < last ? 5 * Math.min(0.8, knots[b].to - knots[b].from) : 0)
      if (cost < next[b]) { next[b] = cost; from[b] = a }
    }
    best = next
    return from
  })
  const spans = []
  for (let j = jobs.length - 1, b = last; j >= 0; j--) { const a = back[j][b]; spans.unshift([Math.max(0, knots[a].to - 0.06), Math.min(long, knots[b].from + 0.14)]); b = a }
  return spans
}

const wanted = process.env.VOICES?.split(' ') ?? Object.keys(cast)
const batches = wanted.flatMap((voice) => { const own = missing.filter(([, line]) => line.voice === voice); return Array.from({ length: Math.ceil(own.length / BATCH) }, (_, i) => ({ i, jobs: own.slice(i * BATCH, (i + 1) * BATCH) })) }).sort((a, b) => a.i - b.i).map(({ jobs }) => jobs)
async function speak(jobs, file) {
  const content = jobs.map(([, { words, style }], i) => ({ type: 'text', text: words + (i < jobs.length - 1 ? ' <long pause>' : ''), annotations: [{ type: 'speech_metadata', style }] }))
  const reply = await ask('interactions', { model: MODEL, input: [{ type: 'user_input', content }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice: ids[jobs[0][1].voice] }] } })
  const sound = reply.steps?.flatMap((s) => s.content ?? []).findLast((c) => c.type === 'audio')?.data
  if (!sound) throw new Error(`Nothing came back for ${jobs[0][0]}`)
  writeFileSync(file, Buffer.from(sound, 'base64'))
}
let made = 0, trouble
const next = async () => {
  for (let jobs; (jobs = batches.shift()); ) {
    const { voice } = jobs[0][1], file = `${raw}${recording(voice, jobs.map(([, { words }]) => words).join())}.wav`
    // Deleted recordings are cut again from what Google sent, if that is still here.
    if (redo || !existsSync(file)) await speak(jobs, file)
    // No silence at either end, all equally loud, and small: a phone fetches them while people talk.
    const quiet = 'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.02', trim = `${quiet},areverse,${quiet.replace('0.02', '0.12')},areverse`
    const spans = cut(await pauses(file), jobs)
    for (const [i, [name]] of jobs.entries()) await run('ffmpeg', ['-v', 'error', '-y', '-i', file, '-af', `atrim=${spans[i].join(':')},asetpts=N/SR/TB,` + `highpass=f=90,${trim},loudnorm=I=-17:TP=-1.5:LRA=7`, '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '48k', '-map_metadata', '-1', `${out}${name}.mp3`])
    made += jobs.length
    console.log(`${voice}: ${jobs.length} lines in ${spans.at(-1)[1].toFixed(0)} s`)
  }
}
// When the quota is used up, what was already asked for still gets finished.
await Promise.all(Array.from({ length: AT_ONCE }, () => next().catch((e) => { trouble ??= e; batches.length = 0 })))
console.log(`${made} made, ${readdirSync(out).length} files`)
if (trouble) throw trouble
