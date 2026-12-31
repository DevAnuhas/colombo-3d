// Plays the game in headless Chromium with real keys, clicks and touches: menus, driving, flying, weather, carts, dogs, crimes, the police, all
// four jobs, and the phone layout. Every scene has its own page, and three run at a time. Screenshots go to tester/out/.
// Usage: pnpm build && pnpm preview in one terminal, then pnpm verify:game [url] [scene...]
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const args = process.argv.slice(2), url = args[0]?.startsWith('http') ? args.shift() : 'http://localhost:4173/'
const out = fileURLToPath(new URL('./out/', import.meta.url)), AT_ONCE = 3
mkdirSync(out, { recursive: true })
const troubles = new Map() // what the pages of a scene complained about
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', ...({ darwin: ['--use-angle=metal'], win32: ['--use-angle=d3d11'] }[process.platform] ?? [])] })
const desktop = { viewport: { width: 1280, height: 720 } }, phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }

/** A page with the game running. `window.sim.game` is the game itself, which the scenes use to set things up, never to act. */
async function start(scene, options = desktop, query = '?test=1') {
  const context = await browser.newContext(options), page = await context.newPage(), problems = []
  troubles.set(scene, problems)
  page.setDefaultTimeout(20_000)
  page.on('pageerror', (e) => problems.push(e.stack))
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()) })
  page.on('requestfailed', (r) => { if (!/^blob:/.test(r.url()) && !(/\.mp3$/.test(r.url()) && r.failure()?.errorText === 'net::ERR_ABORTED')) problems.push(r.url()) }) // a set that nobody hears any more stops loading, and a letter is no music
  // Shaders built so far. Building one takes up to seconds, so after loading there must not be any more.
  await page.addInitScript(() => { window.shaders = 0; const gl = WebGL2RenderingContext.prototype, link = gl.linkProgram; gl.linkProgram = function (p) { window.shaders++; return link.call(this, p) } })
  await page.goto(new URL(query, url).href)
  const settled = async () => {
    await page.waitForTimeout(150)
    await page.waitForFunction(() => window.sim?.loadedTiles > 0 && !sim.pendingTiles && !document.documentElement.classList.contains('loading') && !document.querySelector('.loader'), null, { timeout: 60_000 })
    await page.waitForTimeout(250)
  }
  await settled()
  await page.mouse.move(options.viewport.width / 2, options.viewport.height / 2)
  const pass = (what) => console.log(`pass  ${scene}: ${what}`)
  return {
    page, settled, pass, problems, ev: (f, a) => page.evaluate(f, a), wait: (ms) => page.waitForTimeout(ms), shot: (name) => page.screenshot({ path: `${out}game-${name}.png`, scale: 'css' }),
    key: (k) => page.keyboard.press(k), down: (k) => page.keyboard.down(k), up: (k) => page.keyboard.up(k),
    /** Wait for something to come true. */
    async until(what, f, arg, timeout = 20_000) {
      await page.waitForFunction(f, arg, { timeout }).catch(async () => { throw new Error(`${scene}: ${what}. Now: ${JSON.stringify(await page.evaluate(() => ({ stars: sim.stars, mode: sim.mode, hp: sim.health, money: sim.money, job: sim.job, objective: sim.objective, position: sim.position, speed: sim.speed })))}`) })
      pass(what)
    },
    /** Put the player somewhere without starting the world over. */
    async put(to, heading) {
      await page.evaluate(({ to, heading }) => { const { game } = sim; if (game.ride) { game.ride.teleport(to.x, to.z, heading ?? game.ride.heading); game.ride.speed = 0 } else game.foot.place(to.x, to.z, heading); game.onMove() }, { to, heading })
      await settled()
    },
    async done() {
      assert.deepEqual(problems, [], `${scene}: page errors`)
      await context.close()
    },
  }
}
const goal = () => sim.target
const begin = (id) => sim.game.jobs.starts.find((s) => s.id === id)

const scenes = {
  async menu() {
    const t = await start('menu', desktop, '?test=1&title=1'), { page, ev } = t
    assert.equal(await page.locator('.title h1 img').getAttribute('alt'), 'Colombo Theft Auto')
    assert.equal(await ev(() => sim.playing), false)
    await t.shot('title')
    await page.click('.title nav .main')
    await t.until('Play starts the game', () => sim.playing && document.querySelector('.menu').hidden)
    await t.down('w')
    await t.until('driving', () => sim.speed > 4)
    await t.key('m')
    await t.up('w')
    const before = await ev(() => sim.position)
    await t.wait(600)
    assert.deepEqual(await ev(() => sim.position), before, 'nothing moves while paused')
    t.pass('the map key stops time')
    await page.click('.pane canvas', { position: { x: 640, y: 420 } })
    await t.until('a click on the map sets a destination', () => sim.target && sim.route.length > 1)
    await t.shot('map')
    await page.click('.pause nav [data-go=Credits]')
    assert.ok(await page.locator('.pane a[href="https://www.openstreetmap.org/copyright"]').isVisible() && await page.locator('.pane a[href="./credits.html"]').isVisible(), 'the credits name the map data, which its licence asks for')
    t.pass('the credits name the map data')
    await page.click('.pause nav [data-go=Settings]')
    await page.click('[data-time=Night]')
    await page.click('[data-set=radar]')
    await page.click('[data-set=speed]')
    await page.click('.pause nav [data-go=play]')
    await t.until('settings apply', () => sim.timeOfDay === 'Night' && document.querySelector('.radar').hidden && /km\/h/.test(document.querySelector('.speed').textContent))
    await t.key('Escape')
    await t.until('Escape pauses', () => !sim.playing)
    await page.click('.pause nav [data-go=Settings]')
    await page.click('[data-set=radar]')
    await t.key('Escape')
    await t.until('Escape resumes, with the way to the destination on the minimap', () => sim.playing && /\d+ m|km/.test(document.querySelector('.radar .far').textContent))
    await t.shot('night')
    await t.done()
  },

  async names() {
    const t = await start('names'), { page, ev } = t
    const says = (road, area) => t.until(`on ${road}, at ${area}`, ([road, area]) => document.querySelector('.road').textContent === road && document.querySelector('.area').textContent === area, [road, area])
    await says('Galle Face Centre Road', 'Galle Face')
    await t.key('m')
    const find = page.locator('.find input'), first = page.locator('.find .chosen')
    await find.pressSequentially('nelum pok') // with an M and a P in it, which are keys elsewhere
    assert.equal(await ev(() => sim.playing), false, 'letters typed in the search stay there')
    assert.match(await first.textContent(), /^Nelum Pokuna Theatre/)
    await t.key('Enter')
    await t.until('the search sets a destination beside the place', () => sim.target && Math.hypot(sim.target.x - 2008, sim.target.z - 1797) < 160 && sim.route.length > 1)
    await t.shot('names')
    await find.fill('st michaels')
    assert.match(await first.textContent(), /^St Michael.s Church/)
    await find.fill('cafe')
    const cafes = await page.locator('.find li').allTextContents()
    assert.ok(cafes.length > 4 && cafes.every((c) => /Café|Cafe/i.test(c)), 'a kind of place lists places of that kind')
    await find.fill('r. a. de mel')
    assert.match(await first.textContent(), /^R\. A\. de Mel Mawatha\s*Street/)
    await find.fill('zzzz')
    assert.ok(await page.locator('.find p').isVisible() && !(await page.locator('.find ul').isVisible()), 'says so when nothing has that name')
    t.pass('the search finds names, kinds and streets')
    await t.key('Escape')
    assert.deepEqual([await find.inputValue(), await ev(() => sim.playing)], ['', false], 'Escape empties the search first')
    await t.key('Escape')
    await t.until('and then resumes', () => sim.playing)
    await t.put({ x: 2060, z: 1300 })
    await t.until('the screen says which landmark one is at', () => document.querySelector('.area').textContent === 'Town Hall')
    await t.done()
  },

  async driving() {
    const t = await start('driving'), { page, ev } = t
    await t.down('w')
    await t.until('W accelerates', () => sim.speed > 7)
    await t.until('its engine is heard', () => sim.game.sound.mixer?.mine?.layers.some((l) => l.gain.gain.value > 0.1))
    const yaw = await ev(() => sim.camera.yaw)
    for (let i = 1; i < 8; i++) await page.mouse.move(640 + i * 30, 360)
    assert.ok((await ev(() => sim.camera.yaw)) > yaw + 0.3, 'the mouse turns the camera without a button')
    t.pass('free look')
    await t.until('the camera goes back behind the vehicle', () => Math.abs(Math.atan2(Math.sin(sim.camera.yaw - sim.heading), Math.cos(sim.camera.yaw - sim.heading))) < 0.12)
    await t.up('w')
    await t.down('Space')
    await t.until('the handbrake stops it', () => Math.abs(sim.speed) < 0.5)
    await t.up('Space')
    // Something in the way gives way, and takes the damage.
    await ev(() => { const { x, z } = sim.position, h = sim.heading; window.other = sim.game.motors.add('hatch', '#d1892b', { x: x + Math.sin(h) * 22, z: z - Math.cos(h) * 22, heading: h + 1.4 }); other.owned = true; window.was = { x: other.x, z: other.z } })
    await t.down('w')
    await t.until('a rammed car is shoved, dented and damaged', () => Math.hypot(other.x - was.x, other.z - was.z) > 0.4 && Math.max(...other.dents) > 0.02 && other.hp < other.full)
    await t.up('w')
    assert.equal(await ev(() => sim.stars), 0, 'a bump is no reason to call the police')
    t.pass('a bump is not a crime')
    await t.shot('crash')
    await t.done()
  },

  async walking() {
    const t = await start('walking'), { ev } = t
    await t.key('f')
    await t.until('F gets out', () => sim.mode === 'onfoot')
    const { x, z } = await ev(() => sim.position)
    await t.down('w')
    await t.wait(700)
    await t.down('Shift')
    await t.until('Shift sprints', () => sim.speed > 5.5)
    await t.until('sprinting takes stamina', () => sim.game.foot.stamina < 96)
    await t.key('Space')
    await t.until('Space jumps', () => sim.jumpHeight > 0.3)
    await t.up('Shift')
    await t.up('w')
    const off = await ev(({ x, z }) => { const { position: p, camera } = sim; return Math.abs(Math.atan2(Math.sin(Math.atan2(p.x - x, z - p.z) - camera.yaw), Math.cos(Math.atan2(p.x - x, z - p.z) - camera.yaw))) }, { x, z })
    assert.ok(off < 0.35, `walked ${off.toFixed(2)} rad off where the camera looks`)
    t.pass('W walks where the camera looks')
    // Out of the traffic: the driver has to go.
    await ev(() => {
      const { game } = sim, { others } = game.motors, c = [...others].filter((c) => c.kind !== 'ctb-bus').sort((a, b) => a.speed - b.speed)[0]
      game.foot.place(c.x + Math.cos(c.heading) * 1.7, c.z + Math.sin(c.heading) * 1.7, c.heading)
      game.onMove()
    })
    await t.key('f')
    await t.until('F takes a car, and its driver ends up in the road', () => sim.mode === 'driving' && sim.game.folk.others.some((p) => p.role === 'tuk' || p.role === 'wheel'))
    await t.shot('carjack')
    await t.done()
  },

  async talk() {
    const t = await start('talk'), { ev, page } = t
    await ev(() => { sim.game.save.settings.captions = 'Both' })
    await t.key('f')
    await t.until('on foot', () => sim.mode === 'onfoot')
    /** Stand in front of a passer-by. */
    const meet = () => ev(() => {
      const { game, chase } = sim, { foot, folk } = game
      window.friend ??= [...folk.walkers].filter((w) => w.mood === 'stroll' && !w.mate && !folk.walkers.some((o) => o.mate === w) && !game.collision.circle(w.x, w.z + 1.4, 0.6)).sort((a, b) => Math.hypot(a.x - foot.x, a.z - foot.z) - Math.hypot(b.x - foot.x, b.z - foot.z))[0]
      foot.place(friend.x, friend.z + 1.4, 0)
      chase.yaw = 0.5
    })
    await meet()
    await t.until('a passer-by can be talked to', () => /to talk/.test(document.querySelector('.prompt').textContent))
    await t.key('e')
    await t.until('one of them starts in Sinhala', () => /[\u0d80-\u0dff]/.test(document.querySelector('.speech [lang=si]')?.textContent ?? ''))
    await t.until('they stop and answer', () => friend.mood === 'chat' && sim.game.talk.now.some((s) => s.who === friend))
    await page.evaluate(() => document.fonts.ready)
    assert.ok(await ev(() => [...document.fonts].some((f) => /Sinhala/.test(f.family) && f.status === 'loaded')), 'the Sinhala typeface is there')
    await t.wait(250)
    const box = await page.locator('.speech > div').last().boundingBox()
    assert.equal(await page.locator('.speech > div').count(), await ev(() => sim.game.talk.now.filter((s) => s.who !== sim.game.foot && s.time > 0).length), 'the question makes way for the answer')
    assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 1280, 'the bubble is on the screen')
    await t.shot('talk')
    await t.until('and go on their way', () => friend.mood === 'stroll', null, 45_000) // up to five turns
    await ev(() => { sim.game.save.settings.captions = 'Sinhala'; sim.game.talk.now.length = 0; sim.game.folk.set(friend, 'call', 3.6) })
    await t.until('who phones the police is heard', () => sim.speech.length > 0 && document.querySelector('.speech [lang=si]') && !document.querySelector('.speech [lang=en]'))
    await t.done()
  },

  async voices() {
    const t = await start('voices'), { ev, page } = t, bubbles = () => page.locator('.speech > div').count(), spoken = []
    page.on('response', (r) => { if (/(hero|man-\d|officer)-\w+-[\w-]+\.mp3/.test(r.url())) spoken.push(r.url()) })
    await t.key('f')
    await t.until('on foot', () => sim.mode === 'onfoot')
    const meet = () => ev(() => {
      const { game, chase } = sim, { foot, folk } = game
      game.talk.clear() // others may say what is not recorded yet, and that is written
      game.talk.quiet = 60 // or the friend may be on the phone
      window.friend = [...folk.walkers].filter((w) => w.mood === 'stroll' && w !== window.friend && !w.mate && !folk.walkers.some((o) => o.mate === w) && !game.collision.circle(w.x, w.z + 1.4, 0.6)).sort((a, b) => Math.hypot(a.x - foot.x, a.z - foot.z) - Math.hypot(b.x - foot.x, b.z - foot.z))[0]
      foot.place(friend.x, friend.z + 1.4, 0)
      chase.yaw = 0.5
    })
    const talks = () => page.waitForFunction(() => sim.game.talk.mine?.cast && Object.values(sim.game.talk.mine.cast).includes(friend), null, { timeout: 1500 }).then(() => true, () => false)
    await meet()
    await t.until('somebody to talk to', () => /to talk/.test(document.querySelector('.prompt').textContent))
    await ev(() => { window.log = []; const look = () => { for (const s of sim.game.talk.now) if (!log.some((l) => l.s === s)) log.push({ s, at: performance.now(), rest: () => s.lasts - s.time }); for (const l of log) if (l.s.heard && !l.heard) { l.heard = performance.now(); l.long = l.s.lasts - l.s.time }; requestAnimationFrame(look) }; look() })
    await t.key('e')
    for (let i = 0; i < 4 && !(await talks()); i++) { await meet(); await t.wait(400); await t.key('e') } // they may have walked off in that moment
    await t.until('the player is heard, in their own voice', () => sim.speech.some((s) => s.voice === 'hero' && s.heard))
    assert.equal(await bubbles(), 0, 'no captions for what can be heard')
    await t.until('so are they', () => log.some((l) => l.s.who === friend && l.heard))
    const [asked, answer] = await ev(() => log.filter((l) => l.heard && (l.s.voice === 'hero' || l.s.who === friend)).slice(0, 2).map((l) => ({ heard: l.heard, long: l.long, voice: l.s.voice })))
    assert.ok(answer.heard - asked.heard > (asked.long - 0.6) * 1000, 'nobody talks over the other')
    assert.match([asked, answer].find((l) => l.voice !== 'hero').voice, /^(wo)?man-[01]$/)
    assert.ok(spoken.length > 0 && spoken.length < 12, `only what is said is downloaded, ${spoken.length} so far`)
    await t.shot('voices')
    await t.key('Escape')
    await page.click('.pause nav [data-go=Settings]')
    await page.locator('[data-set=voices]').scrollIntoViewIfNeeded()
    await t.shot('voices-settings')
    await page.locator('[data-set=voices]').click()
    await t.key('Escape')
    await ev(() => sim.game.talk.say(sim.game.foot, 'dog', 2, true))
    await t.until('without voices there are captions', () => sim.speech.some((s) => s.heard === false) && document.querySelector('.speech [lang=si]') && document.querySelector('.speech [lang=en]'))
    await t.done()
  },

  async gossip() {
    const t = await start('gossip'), { ev } = t
    await ev(() => {
      sim.game.sound.voices = sim.game.save.settings.voices = false // then every scene is played, recorded or not
      window.played = new Map()
      // Everybody talks fast, and what happens is written down.
      const look = () => {
        const { talk } = sim.game
        for (const s of talk.now) s.lasts = Math.min(s.lasts, 0.9)
        for (const { id, kind, turn } of talk.plays) { const p = played.get(id) ?? { kind, turns: 0, words: new Set() }; p.turns = Math.max(p.turns, turn + 1); for (const s of talk.now) p.words.add(s.line[0]); played.set(id, p) }
        requestAnimationFrame(look)
      }
      look()
    })
    await t.key('f')
    await t.until('on foot', () => sim.mode === 'onfoot')
    const near = (what) => ev((what) => {
      const { game } = sim, { foot, folk } = game, idle = folk.walkers.filter((w) => w.mood === 'stroll' && !game.collision.circle(w.x, w.z + 4, 0.6))
      window.one = idle.filter((w) => (what === 'pair' ? w.mate : !w.mate && !idle.some((o) => o.mate === w))).sort((a, b) => Math.hypot(a.x - foot.x, a.z - foot.z) - Math.hypot(b.x - foot.x, b.z - foot.z))[0]
      foot.place(one.x, one.z + 4, 0)
    }, what)
    await near('pair')
    await t.until('two strangers talk to each other', () => sim.game.talk.plays.some((p) => p.kind === 'pair'), null, 45_000)
    await t.until('side by side', () => sim.game.folk.walkers.some((w) => w.mood === 'chat' && w.beside && w.beside !== 'phone' && Math.hypot(w.x - w.beside.x, w.z - w.beside.z) < 3.3))
    await t.shot('gossip')
    await t.until('and answer each other', () => [...played.values()].some((p) => p.kind === 'pair' && p.turns > 2))
    // Somebody alone has a phone.
    for (let i = 0; i < 12 && !(await ev(() => [...played.values()].some((p) => p.kind === 'phone'))); i++) { await near('phone'); await t.wait(3500) }
    assert.ok(await ev(() => [...played.values()].some((p) => p.kind === 'phone')), 'somebody is on the phone')
    t.pass('somebody is on the phone')
    // The same person three times: two conversations, then they have to go.
    await ev(() => {
      const { game, chase } = sim, { foot, folk } = game
      window.friend = folk.walkers.filter((w) => w.mood === 'stroll' && !w.mate && !folk.walkers.some((o) => o.mate === w) && !game.collision.circle(w.x, w.z + 1.4, 0.6)).sort((a, b) => Math.hypot(a.x - foot.x, a.z - foot.z) - Math.hypot(b.x - foot.x, b.z - foot.z))[0]
      game.talk.theirs = null
      game.talk.quiet = 999 // the others have said enough
      window.before = new Set(played.keys())
      window.meet = () => { foot.place(friend.x, friend.z + 1.4, 0); chase.yaw = 0.5 }
    })
    for (const times of [1, 2, 3]) {
      await t.until(`talk number ${times}`, () => { if (friend.mood === 'stroll' && sim.game.stranger !== friend) meet(); return sim.game.stranger === friend })
      const talks = () => ev(() => sim.game.talk.plays.some((p) => p.kind === 'chat' || p.kind === 'bye'))
      for (let i = 0; i < 4 && !(await talks()); i++) { // they may have walked on just then
        await ev(() => { if (sim.game.stranger !== friend) meet() })
        await t.key('e')
        await t.wait(500)
      }
      assert.ok(await talks(), `talk number ${times} starts`)
      await t.until('and ends', () => !sim.game.talk.plays.some((p) => p.kind === 'chat' || p.kind === 'bye'), null, 30_000)
    }
    const mine = await ev(() => [...played].filter(([id, p]) => !before.has(id) && (p.kind === 'chat' || p.kind === 'bye')).map(([, p]) => p.kind))
    assert.deepEqual(mine, ['chat', 'chat', 'bye'], 'two different conversations and a goodbye')
    await ev(() => meet())
    await t.wait(600)
    assert.notEqual(await ev(() => sim.game.stranger === friend), true, 'then they have had enough')
    // Nothing comes back before everything else was heard, not even after a restart.
    const again = await ev(() => { const { talk } = sim.game, seen = new Set(talk.heard), all = [], fits = (s) => s.kind === 'pair'; for (let s = talk.choose(fits); s && !seen.has(s.id); s = talk.choose(fits)) { seen.add(s.id); all.push(s.id) } return { pairs: all.length, kept: sim.game.save.progress.heard.length } })
    assert.ok(again.pairs >= 20 && again.kept >= again.pairs, `no repeats: ${JSON.stringify(again)}`)
    t.pass(`${again.pairs} more conversations between strangers before one comes back`)
    await t.done()
  },

  async crime() {
    const t = await start('crime'), { page, ev } = t
    await t.key('f')
    await t.until('on foot', () => sim.mode === 'onfoot')
    /** Stand next to a passer-by and look at them. */
    const face = (gap) => ev((gap) => {
      const { game, chase } = sim, { foot, folk } = game
      if (!window.prey) window.prey = [...folk.walkers].filter((w) => w.hp > 0 && w.mood !== 'down' && !game.collision.circle(w.x, w.z + gap, 0.6)).sort((a, b) => Math.hypot(a.x - foot.x, a.z - foot.z) - Math.hypot(b.x - foot.x, b.z - foot.z))[0]
      foot.place(prey.x, prey.z + gap, 0)
      chase.yaw = Math.atan2(prey.x - foot.x, foot.z - prey.z)
      return prey.hp
    }, gap)
    for (let i = 0; i < 12 && (await face(0.95)) > 80; i++) {
      await page.mouse.click(640, 360)
      await t.wait(330)
      if (await ev(() => prey.hp < 80)) break
    }
    assert.ok(await ev(() => prey.hp < 80), 'a punch hurts')
    t.pass('a punch lands')
    assert.equal(await ev(() => sim.stars), 0, 'nobody knows yet')
    await t.until('somebody phones, and that is one star', () => sim.stars === 1, null, 30_000)
    await ev(() => sim.game.police.reset())
    // The gun.
    await t.key('2')
    await t.put({ x: 40, z: 425 }, 0) // the lawn, with nothing in the line of fire
    await ev(() => { const { x, z } = sim.position; window.prey = sim.game.folk.add({ x, z: z - 6, heading: 0 }, 'street', 'stand'); sim.chase.yaw = 0 })
    await page.mouse.down({ button: 'right' })
    await t.wait(450)
    await ev(() => { const { from } = sim.game.sights; sim.chase.yaw = Math.atan2(prey.x - from.x, from.z - prey.z); sim.chase.pitch = Math.atan2(from.y - prey.y - 1.15, Math.hypot(prey.x - from.x, prey.z - from.z)) })
    await t.wait(80)
    await t.shot('aim')
    const { clip, hp } = await ev(() => ({ clip: sim.game.foot.clip, hp: prey.hp }))
    await page.mouse.click(640, 360) // with the other button still down
    await t.wait(300)
    const after = await ev(() => ({ clip: sim.game.foot.clip, hp: prey.hp }))
    assert.ok(after.clip === clip - 1 && after.hp < hp, `one click while aiming, one shot, one hit: ${JSON.stringify({ clip, hp, after })}`)
    t.pass('aim and shoot')
    await page.mouse.up({ button: 'right' })
    // Unseen for long enough, they give up.
    await ev(() => { sim.game.police.reset(); sim.game.police.off = false; sim.game.police.alarm(1, sim.position) })
    await t.put({ x: 1124, z: 1102 })
    await t.until('out of sight, the stars go away', () => sim.stars === 0, null, 45_000)
    await t.done()
  },

  async busted() {
    const t = await start('busted'), { ev } = t
    await t.key('f')
    await ev(() => sim.game.police.alarm(1, sim.position))
    await t.until('a patrol turns up', () => sim.police.length > 0)
    await t.until('and sees the player', () => sim.seen)
    await t.shot('pursuit')
    await t.until('standing still gets one arrested', () => document.querySelector('.banner h2')?.textContent === 'Busted', null, 45_000)
    await t.shot('busted')
    assert.deepEqual(await ev(() => sim.money), { cash: 0, bank: 1500 }, 'the cash is gone, the bank is not')
    await t.until('back outside the police station, unknown to the police', () => !sim.stars && sim.playing && Math.hypot(sim.position.x + 110, sim.position.z + 873) < 60 && !document.documentElement.dataset.over)
    await t.done()
  },

  async wasted() {
    const t = await start('wasted'), { ev } = t
    await t.key('f')
    await ev(() => sim.game.police.alarm(3, sim.position))
    await t.until('at three stars they shoot', () => sim.health < 100, null, 45_000)
    await t.shot('shootout')
    await t.until('until one is wasted', () => document.querySelector('.banner h2')?.textContent === 'Wasted', null, 45_000)
    await t.shot('wasted')
    await t.until('and wakes up healthy at the hospital', () => sim.health === 100 && Math.hypot(sim.position.x - 1006, sim.position.z - 829) < 60)
    await t.done()
  },

  async fares() {
    const t = await start('fares'), { ev } = t
    await t.key('t')
    await t.until('T finds a passenger, with a route there', () => /passenger/.test(sim.objective) && sim.route.length > 1)
    await t.wait(500)
    await t.shot('fares')
    await t.put(await ev(goal))
    await t.until('the passenger walks up and gets in', () => sim.game.jobs.aboard !== null && /^Drive to/.test(sim.objective))
    await t.put(await ev(goal))
    await t.until('and pays at the other end', () => sim.money.cash > 250)
    await t.key('t')
    await t.until('T again stops it', () => sim.job === null)
    await t.done()
  },

  async race() {
    const t = await start('race'), { page, ev } = t
    await t.put(await ev(begin, 'race'))
    await t.until('the start offers the race', () => /race|Run/.test(document.querySelector('.prompt').textContent))
    await t.key('e')
    await t.down('w')
    await t.wait(900)
    assert.ok((await ev(() => sim.speed)) < 0.5, 'nobody jumps the start')
    await t.up('w')
    await t.until('three, two, one', () => /checkpoints/.test(sim.objective))
    await t.shot('race')
    for (let i = 0; i < 14 && (await ev(() => sim.job)); i++) { await t.put(await ev(goal)); await t.wait(150) }
    await t.until('Mission passed, with the money in the bank', () => document.querySelector('.banner h2')?.textContent === 'Mission passed' && sim.money.bank >= 2700)
    await t.shot('passed')
    assert.ok(await page.locator('.banner .pay').isVisible())
    await t.done()
  },

  async order() {
    const t = await start('order'), { ev } = t
    await t.key('f')
    await t.put(await ev(begin, 'order'))
    await t.key('e')
    await t.until('the garage wants a car', () => /^Steal the/.test(sim.objective))
    await t.put(await ev(() => { const c = sim.game.jobs.car; return { x: c.x + Math.cos(c.heading) * 1.6, z: c.z + Math.sin(c.heading) * 1.6 } }))
    await t.key('f')
    await t.until('its alarm brings the police', () => sim.stars === 2 && /Lose the police/.test(sim.objective))
    await ev(() => sim.game.police.reset())
    await t.until('then it goes to the garage', () => /garage/.test(sim.objective))
    await t.put(await ev(goal))
    await t.until('Mission passed', () => document.querySelector('.banner h2')?.textContent === 'Mission passed' && sim.money.bank > 5500 && sim.mode === 'onfoot')
    await t.done()
  },

  async bag() {
    const t = await start('bag'), { ev } = t
    await t.key('f')
    await t.put(await ev(begin, 'bag'))
    await t.key('e')
    await t.until('there is a bag', () => /bag/.test(sim.objective))
    await t.put(await ev(goal))
    await t.until('taking it is a trap', () => sim.stars === 3 && sim.game.foot.bag)
    await t.shot('bag')
    await ev(() => sim.game.police.reset())
    await t.until('then it goes to the lake', () => /boat house/.test(sim.objective))
    await t.put(await ev(goal))
    await t.until('Mission passed', () => document.querySelector('.banner h2')?.textContent === 'Mission passed' && sim.money.bank === 9500)
    await t.done()
  },

  async weather() {
    const t = await start('weather'), { page, ev } = t
    assert.deepEqual(await ev(() => sim.weather), { storm: 0, rain: 0, wet: 0, pools: 0 })
    // How far it slides before it stands, from the same speed.
    const stops = async () => {
      await t.put({ x: 40, z: 600 }, 0)
      return ev(() => { const { game } = sim, m = game.ride, from = { x: m.x, z: m.z }; m.speed = 16; for (let i = 0; i < 600 && m.speed > 0.1; i++) m.step(1 / 120, { throttle: -1, steer: 0, brake: false }); return Math.hypot(m.x - from.x, m.z - from.z) })
    }
    const dry = await stops()
    await ev(() => sim.sky.pick('Sunset'))
    await t.until('the sun goes down by itself', () => (sim.sky.hour > 17.8 || (sim.sky.hour += 0.2)) && sim.timeOfDay === 'Sunset')
    await t.key('Escape')
    await page.click('.pause nav [data-go=Settings]')
    await page.click('[data-weather=Rain]')
    await page.click('[data-time=Morning]')
    await page.click('.pause nav [data-go=play]')
    await t.until('Rain in the settings makes it rain', () => sim.playing && sim.weather.rain === 1 && sim.weather.wet > 0.9)
    await t.until('people put up umbrellas', () => sim.game.people.umbrellas.count > 0)
    await ev(() => { sim.sky.weather.bolt = 0 })
    await t.until('lightning', () => sim.weather.rain === 1 && sim.sky.weather.strike < 1)
    assert.ok((await stops()) > dry * 1.12, 'wet roads take longer to stop on')
    t.pass('wet roads take longer to stop on')
    await t.shot('rain')
    await ev(() => { const w = sim.sky.weather; w.pick('Clear'); w.storm = w.rain = 0 })
    await t.until('it dries, and puddles are the last to go', () => { const { wet, pools, rain } = sim.weather; return !rain && wet < 0.985 && pools > wet })
    await t.shot('after-rain')
    await t.done()
  },

  async street() {
    const t = await start('street'), { ev, page } = t
    await t.key('f')
    await t.until('on foot', () => sim.mode === 'onfoot')
    await t.put({ x: 0, z: 440 })
    await t.until('kites fly over Galle Face', () => sim.game.life.kites.up >= 6 && sim.game.life.kites.flyers.filter((f) => f.who?.mood === 'post').length >= 4)
    // Stand at a cart, on the side where one is served.
    const cart = await ev(() => {
      const { game } = sim, s = game.life.stalls.list.filter((s) => s.fare === 'thambili' && s.seller).sort((a, b) => Math.hypot(a.x, a.z - 440) - Math.hypot(b.x, b.z - 440))[0]
      for (const g of s.guests.splice(0)) game.folk.remove(g)
      game.foot.place(s.x + Math.sin(s.heading) * 1.3, s.z - Math.cos(s.heading) * 1.3, s.heading + Math.PI)
      sim.chase.yaw = 0.6
      game.foot.hp = 50
      return { x: s.x, z: s.z }
    })
    await t.until('a cart sells king coconuts', () => document.querySelector('.prompt').textContent.includes('buy a king coconut for LKR 200'))
    const before = await ev(() => sim.money)
    await t.key('e')
    await t.until('it costs money and does good', () => sim.health > 80 && sim.game.foot.snack?.what === 'thambili')
    const after = await ev(() => sim.money)
    assert.equal(before.cash + before.bank - after.cash - after.bank, 200)
    await t.until('the seller has something to say', () => sim.speech.some(({ si }) => /[\u0d80-\u0dff]/.test(si)))
    await t.wait(500)
    await t.shot('cart')
    await ev(() => { sim.game.save.progress.cash = sim.game.save.progress.bank = 0 })
    await t.until('without money there is only the price', () => /costs LKR 200/.test(document.querySelector('.prompt').textContent))
    // Dogs.
    await ev(({ x, z }) => {
      const { game } = sim, { foot } = game
      foot.place(x + 14, z + 16, 0)
      window.dog = game.life.strays.pack[0]
      Object.assign(dog, { x: foot.x, z: foot.z - 1.2, mood: 'sit', time: 0, lasts: 60, speed: 0 })
      game.save.progress.cash = 250
    }, cart)
    await t.until('a dog can be patted', () => /pat the dog/.test(document.querySelector('.prompt').textContent))
    await t.key('e')
    await t.down('w')
    await t.wait(2600)
    await t.up('w')
    await t.until('and comes along', () => dog.mood === 'follow' && Math.hypot(dog.x - sim.game.foot.x, dog.z - sim.game.foot.z) < 3)
    await ev(() => { const f = sim.game.foot, h = f.heading + 2.5; sim.look([f.x + Math.sin(h) * 4.2, 1.7, f.z - Math.cos(h) * 4.2], [(f.x + dog.x) / 2, 0.7, (f.z + dog.z) / 2], 45) })
    await t.wait(250)
    await t.shot('dog')
    await ev(() => sim.look())
    await ev(() => { window.flock = sim.game.life.crows.flocks[0]; sim.game.folk.scare(flock, 20, 3) })
    await t.until('a bang puts up the crows, and the dog runs', () => flock.birds.filter((b) => b.way < 1 && b.y > 2).length > 2)
    await ev(() => { const w = sim.sky.weather; w.pick('Rain'); w.storm = w.rain = 1 })
    await t.until('the kites come down for the rain', () => sim.game.life.kites.up === 0)
    await ev(() => { const w = sim.sky.weather; w.pick('Clear'); w.storm = w.rain = 0 })
    // A bus halt.
    await ev(() => { const h = sim.game.life.halts.list.filter((h) => h.served).sort((a, b) => Math.hypot(a.x - 297, a.z - 1059) - Math.hypot(b.x - 297, b.z - 1059))[0]; sim.teleport(h.x - Math.sin(h.heading) * 1.5 + Math.cos(h.heading) * 6, h.z + Math.cos(h.heading) * 1.5 + Math.sin(h.heading) * 6, h.heading) })
    await t.settled()
    await t.until('people wait at the halts', () => sim.game.life.halts.list.reduce((n, h) => n + h.crowd.length, 0) > 2)
    await ev(() => { const h = sim.game.life.halts.list.filter((h) => h.crowd.length)[0], at = (a, r) => [h.x + Math.sin(h.heading) * a + Math.cos(h.heading) * r, h.z - Math.cos(h.heading) * a + Math.sin(h.heading) * r], [x, z] = at(-4.5, -7), [u, v] = at(1.5, 1); sim.look([x, 3.4, z], [u, 1.2, v], 58); window.halt = h })
    await t.until('a bus comes to the halt', () => halt.bus?.time > 1.8, undefined, 150_000)
    await t.shot('bus')
    await t.until('a bus stops, and people get on and off', () => sim.game.life.halts.count.on > 0 && sim.game.life.halts.count.off > 0, undefined, 150_000)
    await t.done()
  },
  async parties() {
    const t = await start('parties'), { ev } = t
    await ev(() => { sim.sky.pick('Night'); sim.sky.weather.pick('Clear') })
    await t.key('f')
    await t.until('on foot', () => sim.mode === 'onfoot')
    await t.put({ x: -1297, z: 116 }, Math.PI / 2)
    await t.until('people dance on the beach', () => { const p = sim.game.life.parties.state[0]; return p.on === 1 && p.dancing > 30 })
    await t.until('the set plays', () => sim.game.sound.set?.set === 'beach')
    await t.until('lights and crowd keep up with it', () => { const { set } = sim.game.sound, { list } = sim.game.life.parties; return set && Math.abs(set.time - list[0].clock) < 0.12 })
    await t.until('the title of the track is shown', () => /♪ .+ — .+/.test(document.querySelector('#hud').textContent))
    await t.until('E is offered', () => /to dance/.test(document.querySelector('.boxes').textContent))
    await t.key('e')
    await t.until('E dances', () => sim.game.foot.dance?.beat > 0)
    // The loudest bars are the brightest: the lamps must not turn the sand, and with it the whole picture, white.
    await ev(() => { const { parties } = sim.game.life; parties.sync = () => {}; parties.list[0].clock = 500 })
    await t.wait(1500)
    /** How much of the picture is white. */
    const blank = async () => ev(async (png) => {
      const v = new OffscreenCanvas(320, 180).getContext('2d')
      v.drawImage(await createImageBitmap(await (await fetch(png)).blob()), 0, 0, 320, 180)
      const { data } = v.getImageData(0, 0, 320, 180)
      let n = 0
      for (let i = 0; i < data.length; i += 4) n += Math.min(data[i], data[i + 1], data[i + 2]) > 225
      return n / 57600
    }, 'data:image/png;base64,' + (await t.page.screenshot()).toString('base64'))
    assert.ok(await blank() < 0.05, 'the lights on the beach do not turn the picture white')
    await ev(() => { delete sim.game.life.parties.sync })
    await t.shot('party-beach')
    await t.down('w')
    await t.until('walking stops it', () => !sim.game.foot.dance)
    await t.up('w')
    assert.equal(await ev(() => sim.game.life.parties.found), false)
    await ev(() => { sim.game.life.parties.stay = 43 })
    await t.until('somebody tells about the shed', () => sim.game.life.parties.found && /269/.test(document.querySelector('#hud').textContent))
    await t.put({ x: -1428, z: -1420 }, Math.PI / 2)
    await t.until('people dance in the shed', () => sim.game.life.parties.state[1].dancing > 20)
    await t.until('to a set of its own', () => sim.game.sound.set?.set === 'yard')
    await t.shot('party-shed')
    // The festival: a big crowd, of which the closest are people, and nothing to hear but the music.
    await t.put({ x: -1470, z: -108 }, 0)
    await t.until('hundreds come to the festival', () => { const p = sim.game.life.parties.state[2]; return p.crowd > 300 && p.dancing > 40 })
    await t.until('to one long set', () => sim.game.sound.set?.set === 'night')
    await t.until('the street goes quiet on its dance floor', () => { const { mixer, deck } = sim.game.sound; return mixer.street.gain.value < 0.01 && deck.shape.frequency.value > 19_000 })
    await ev(() => { const { parties } = sim.game.life; parties.sync = () => {}; parties.list[2].clock = 540 })
    await t.wait(1500)
    assert.ok(await blank() < 0.05, 'the lights of the festival do not turn the picture white')
    await ev(() => { delete sim.game.life.parties.sync })
    await t.shot('party-night')
    // Music of the player's own: here a set of the game under another name, whose beat is known.
    await ev(async (url) => { const { crate } = sim.game.sound; await crate.put([new File([await (await fetch(url)).blob()], 'my_own set.mp3', { type: 'audio/mpeg' }), new File(['nothing'], 'letter.mp3')]) }, await ev(() => performance.getEntriesByType('resource').map((r) => r.name).find((n) => /beach.*\.mp3/.test(n))))
    await t.until('a file of one\'s own plays instead', () => sim.game.sound.mine?.title === 'my own set' && sim.game.sound.crate.files.length === 1)
    await ev(() => { sim.game.sound.deck.tape.currentTime = 60 })
    await t.until('its name is shown', () => /♪ my own set/.test(document.querySelector('#hud').textContent))
    await t.until('its beat is found', () => { const { deck } = sim.game.sound; return deck.beat.sure && Math.abs(deck.beat.bpm - 124) < 1 && (() => { const off = deck.beat.beat - (deck.tape.currentTime * 124) / 60; return Math.abs(off - Math.round(off)) < 0.15 })() }, undefined, 40_000)
    await t.until('lights and crowd follow it', () => Math.abs(sim.game.life.parties.list[2].pulse.beat - sim.game.sound.deck.beat.beat) < 0.2)
    await ev(() => sim.game.sound.crate.empty())
    await t.until('without it the set goes on', () => sim.game.sound.set?.set === 'night')
    await t.put({ x: -1470, z: -18 }, 0)
    await t.until('figures take the places of those left behind', () => { const { list } = sim.game.life.parties; return [...list[2].guests.values()].every((g) => Math.hypot(g.x - sim.position.x, g.z - sim.position.z) < 45) })
    await t.put({ x: -1470, z: -108 }, 0)
    await ev(() => { sim.game.foot.ammo = 50; sim.game.foot.clip = 12; sim.game.wield('pistol') })
    await t.wait(500)
    await t.page.mouse.down()
    await t.wait(400)
    await t.page.mouse.up()
    await t.until('a shot empties the lawn', () => sim.game.life.parties.state[2].crowd < 40, undefined, 40_000)
    await ev(() => { sim.game.police.stars = 0 })
    await t.put({ x: -1297, z: 116 }, Math.PI / 2)
    await t.until('the street is heard again away from it', () => sim.game.life.parties.state[0].on === 1)
    await ev(() => { const w = sim.sky.weather; w.pick('Rain'); w.storm = w.rain = 1 })
    await t.until('rain ends the one on the beach', () => sim.game.life.parties.state[0].on === 0 && sim.game.sound.set?.set !== 'beach', undefined, 30_000)
    await ev(() => { const w = sim.sky.weather; w.pick('Clear'); w.storm = w.rain = 0; sim.sky.pick('Noon') })
    await t.until('nobody plays at noon', () => sim.game.life.parties.state.every((p) => p.on === 0))
    await t.done()
  },
  async smooth() {
    const t = await start('smooth', phone), { ev } = t, before = await ev(() => shaders)
    const calm = async (what, f, ms = 1200) => { await ev(f); await t.wait(ms); assert.equal(await ev(() => shaders) - before, 0, 'no shader is built for ' + what) }
    await calm('the night', () => sim.sky.pick('Night'))
    await calm('rain', () => { const w = sim.sky.weather; w.pick('Rain'); w.storm = w.rain = 1 }, 2000)
    await calm('getting out', () => sim.game.interact())
    await calm('a pistol', () => { const { game } = sim; game.foot.ammo = 50; game.foot.clip = 12; game.wield('pistol') })
    await calm('the police', () => { sim.game.police.stars = 3 }, 3000)
    await calm('a view from the air', () => sim.look([0, 220, 400], [300, 0, 0], 60), 2500)
    await ev(() => { sim.look(); sim.teleport(1010, -1080, 0) })
    await t.settled()
    await calm('another part of town', () => {})
    await ev(() => sim.teleport(-1297, 116, Math.PI / 2))
    await t.settled()
    await calm('the party on the beach', () => { sim.sky.pick('Night'); const w = sim.sky.weather; w.pick('Clear'); w.storm = w.rain = 0 }, 4000)
    await ev(() => sim.teleport(-1428, -1420, Math.PI / 2))
    await t.settled()
    await calm('the party in the shed', () => {}, 2500)
    await ev(() => sim.teleport(-1470, -108, 0))
    await t.settled()
    await calm('the festival', () => {}, 4000)
    for (const level of ['Low', 'High', 'Medium']) {
      await t.page.tap('.halt')
      await t.page.tap('.pause nav [data-go=Settings]')
      await t.page.tap(`[data-level=${level}]`)
      await t.page.tap('.pause nav [data-go=play]')
      await calm(level + ' graphics', () => {})
      assert.equal(await ev(() => sim.graphicsQuality), level)
      await t.shot('graphics-' + level.toLowerCase())
    }
    t.pass('no shader is built after loading, whatever happens')
    await t.done()
  },
  async helicopter() {
    const t = await start('helicopter'), { page, ev } = t
    await t.key('f')
    await t.until('on foot', () => sim.mode === 'onfoot')
    await ev(() => { const h = sim.vehicles.filter((v) => v.kind === 'helicopter').sort((a, b) => Math.hypot(a.x - sim.position.x, a.z - sim.position.z) - Math.hypot(b.x - sim.position.x, b.z - sim.position.z))[0]; sim.game.foot.place(h.x + 2.6, h.z + 1, 0); sim.game.onMove() })
    await t.until('one stands on Galle Face Green', () => /fly the helicopter/.test(document.querySelector('.boxes').textContent))
    await t.key('f')
    await t.until('F gets in, and nobody minds', () => sim.game.flyer && sim.stars === 0)
    await t.down('Space')
    await t.until('Space climbs', () => sim.game.flyer.y > 40)
    await t.up('Space')
    await t.key('f')
    await t.until('nobody gets out in the air', () => sim.game.feed.line === 'Land first' && sim.game.flyer)
    await t.down('w')
    await t.until('W flies', () => sim.game.flyer.speed > 35 && /m up, \d+ km\/h/.test(document.querySelector('.speed').textContent))
    await t.shot('fly')
    await t.up('w')
    await t.until('letting go hovers', () => Math.abs(sim.game.flyer.speed) < 1 && sim.game.flyer.y > 30)
    // Towards the Lotus Tower, at the height of its shaft.
    const air = async (x, y, z, heading) => { await ev(([x, y, z, heading]) => { const { game } = sim, f = game.flyer; f.teleport(x, z, heading); Object.assign(f, { y, vy: 0, landed: false }); game.onMove() }, [x, y, z, heading]); await t.settled() }
    const tower = await ev(() => { let best = { h: 0 }; for (let x = 1300; x < 1700; x += 2) for (let z = -100; z < 300; z += 2) { const h = sim.game.fields.roofs.at(x, z); if (h > best.h) best = { x, z, h } } return best })
    assert.ok(tower.h > 300, 'the Lotus Tower is there to fly into')
    await air(tower.x, 90, tower.z + 110, 0)
    await t.down('w')
    await t.until('a tower stops it, and it goes on flying', () => sim.game.flyer.collisions > 0 && sim.game.flyer.hp > 0 && sim.health > 0)
    await t.wait(1500)
    await t.up('w')
    assert.ok(await ev(() => sim.game.fields.roofs.at(sim.game.flyer.x, sim.game.flyer.z) < sim.game.flyer.y), 'it is not inside the tower')
    // Down on a flat roof, then a walk over its edge.
    const roof = await ev(() => {
      const { roofs } = sim.game.fields, flat = (x, z, h) => { for (let a = -8; a <= 8; a += 4) for (let c = -8; c <= 8; c += 4) if (Math.abs(roofs.at(x + a, z + c) - h) > 0.3) return false; return true }
      for (let x = 0; x < 1500; x += 3) for (let z = 200; z < 2000; z += 3) {
        const h = roofs.at(x, z)
        if (h > 9 && h < 14 && flat(x, z, h)) for (const [dx, dz, heading] of [[0, -1, 0], [1, 0, Math.PI / 2], [0, 1, Math.PI], [-1, 0, -Math.PI / 2]]) {
          const way = Array.from({ length: 26 }, (_, i) => roofs.at(x + dx * i, z + dz * i)), edge = way.findIndex((w) => w < h - 1)
          if (edge > 0 && edge < 18 && way.slice(edge + 1).every((w) => w === 0) && way.slice(0, edge).every((w) => Math.abs(w - h) < 0.3)) return { x, z, h, heading }
        }
      }
    })
    await air(roof.x, roof.h + 10, roof.z, roof.heading)
    await t.down('Shift')
    await t.until('Shift lands it on a roof, unharmed', (h) => sim.game.flyer.landed && Math.abs(sim.game.flyer.y - h) < 0.6, roof.h)
    await t.up('Shift')
    await t.shot('roof')
    await t.key('f')
    await t.until('F gets out onto the roof', (h) => sim.mode === 'onfoot' && Math.abs(sim.game.foot.y - h) < 0.6, roof.h)
    const hp = await ev(() => sim.health)
    await t.down('w')
    await t.until('walking over the edge falls to the street, and hurts', (hp) => sim.game.foot.y < 1 && sim.health < hp, hp)
    await t.up('w')
    await t.done()
  },

  async phone() {
    const t = await start('phone', phone), { page, ev } = t
    const cdp = await page.context().newCDPSession(page), fingers = new Map(), send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers.values()] })
    const press = async (id, selector, dx = 0) => { const b = await page.locator(selector).boundingBox(), at = { x: b.x + b.width / 2, y: b.y + b.height / 2, id }; fingers.set(id, at); await send('touchStart'); if (dx) { fingers.set(id, { ...at, x: at.x + dx }); await send('touchMove') } }
    const lift = async (id) => { fingers.delete(id); await send('touchEnd') }
    await press(1, '[data-do=go]')
    await t.until('Go drives', () => sim.speed > 4)
    const h = await ev(() => sim.heading)
    await press(2, '.stick', 40)
    await t.wait(500)
    assert.ok((await ev(() => sim.heading)) > h + 0.05, 'the stick steers while the other thumb drives')
    t.pass('two thumbs')
    await lift(2)
    await lift(1)
    await press(1, '[data-do=back]')
    await t.until('Brake stops and reverses', () => sim.speed < -0.5)
    await lift(1)
    const yaw = await ev(() => sim.camera.yaw)
    fingers.set(3, { x: 200, y: 420, id: 3 })
    await send('touchStart')
    for (let i = 1; i < 6; i++) { fingers.set(3, { x: 200 + i * 12, y: 420, id: 3 }); await send('touchMove') }
    await lift(3)
    assert.ok(Math.abs((await ev(() => sim.camera.yaw)) - yaw) > 0.1, 'a swipe looks around')
    t.pass('a swipe looks around')
    await page.tap('[data-do=exit]')
    await t.until('Exit gets out', () => sim.mode === 'onfoot')
    await page.tap('[data-do=swap]')
    await page.tap('[data-do=aim]')
    const clip = await ev(() => sim.game.foot.clip)
    await page.tap('[data-do=fire]')
    await t.until('Shoot shoots', (clip) => sim.game.foot.clip < clip, clip)
    await page.tap('[data-do=aim]')
    await ev(() => sim.game.police.alarm(1, sim.position))
    // Nothing may sit on top of anything else, on any common phone or tablet, upright or sideways, walking, driving or flying.
    const parts = ['.radar', '.halt', '.corner', '.vitals', '.boxes', '.stick', '.thumbs.driving button', '.thumbs.walking button', '.thumbs.flying button', '.words', '.place']
    const clashes = () => ev((parts) => {
      const boxes = parts.flatMap((p) => [...document.querySelectorAll('#hud ' + p)].map((n) => [p, n.getBoundingClientRect()])).filter(([, b]) => b.width && b.height), found = []
      for (const [i, [p, a]] of boxes.entries()) {
        if (a.left < -0.5 || a.top < -0.5 || a.right > innerWidth + 0.5 || a.bottom > innerHeight + 0.5) found.push(`${p} off screen`)
        for (const [q, b] of boxes.slice(i + 1)) if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) found.push(`${p} on ${q}`)
      }
      return found
    }, parts)
    for (const how of ['on foot', 'driving', 'flying']) {
      if (how === 'driving') {
        await ev(() => sim.game.police.reset())
        await page.tap('[data-do=enter]')
        await t.until('Enter gets back in', () => sim.mode === 'driving')
        await ev(() => sim.game.jobs.begin('fares'))
      }
      if (how === 'flying') {
        await page.tap('[data-do=exit]')
        await t.until('Exit gets out again', () => sim.mode === 'onfoot')
        await ev(() => { const h = sim.vehicles.find((v) => v.kind === 'helicopter'); sim.game.foot.place(h.x + 2.6, h.z + 1, 0); sim.game.onMove() })
        await page.tap('[data-do=enter]')
        await t.until('Enter gets into the helicopter', () => sim.game.flyer)
        await press(1, '[data-do=climb]')
        await t.until('Up climbs', () => sim.game.flyer.y > 25)
        await lift(1)
        await press(1, '.stick', 0)
        fingers.set(1, { ...fingers.get(1), y: fingers.get(1).y - 40 })
        await send('touchMove')
        await t.until('the stick flies it', () => sim.game.flyer.speed > 12)
        await lift(1)
        await press(1, '[data-do=sink]')
        await t.until('Down comes down', () => sim.game.flyer.vy < -1)
        await lift(1)
      }
      for (const [width, height] of [[390, 844], [320, 568], [360, 740], [430, 932], [844, 390], [667, 375], [820, 1180]]) {
        await page.setViewportSize({ width, height })
        await t.wait(220)
        assert.deepEqual(await clashes(), [], `${width} x ${height}, ${how}`)
      }
      t.pass(`seven screen sizes ${how}, nothing overlaps`)
      await page.setViewportSize(phone.viewport)
      await t.wait(200)
      await t.shot({ 'on foot': 'phone-walk', driving: 'phone-drive', flying: 'phone-fly' }[how])
    }
    await page.tap('.halt')
    await t.until('the pause button pauses', () => !sim.playing)
    await t.done()
  },
}

const queue = args.length ? args : Object.keys(scenes), failures = []
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let scene = queue.shift(); scene; scene = queue.shift()) await scenes[scene]().catch((e) => { failures.push(scene); console.error(`FAIL  ${scene}: ${e.message}`, ...(troubles.get(scene) ?? []).slice(0, 5)) })
}))
await browser.close()
if (failures.length) { console.error(`\nfailed: ${failures.join(', ')}`); process.exit(1) }
console.log('every scene passed without console, page or request errors')
