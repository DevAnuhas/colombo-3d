/** The title screen and the pause screen: map, jobs, settings, controls. */
import { catalogue, clock, type Icon } from '../game/Jobs'
import { distance, type Point } from '../game/Roads'
import type { Sandbox } from '../game/Sandbox'
import { captions, type JobId } from '../game/Save'
import { levels, type Graphics } from '../render/Graphics'
import { times, type Lighting } from '../render/Lighting'
import { skies, type Sky } from '../world/weather'
import { names, naming, type Hit } from '../names'
import { sheetFor, type CityMap, type Paint } from './CityMap'
import logo from '../../../assets/logo.svg'
import { signs, stamp } from './icons'
import { drawLabels } from './Labels'
import { loader } from './Loader'
import { ROUTE } from './Radar'

const paint: Paint = { land: '#2b2d49', water: '#1b4256', green: '#2d4148', edge: '#1d1e33', roads: ['#5a5d7a', '#8a8da8', '#c3c5d6'], building: '#373a59' }
const tabs = ['Map', 'Jobs', 'Settings', 'Controls', 'Credits'] as const
type Tab = (typeof tabs)[number]
type Rect = [x0: number, y0: number, x1: number, y1: number]
const keys: [string, string][] = [
  ['W A S D', 'Drive or run'], ['Mouse', 'Look around'], ['F', 'Get in or out'], ['Space', 'Handbrake or jump'], ['Shift', 'Sprint'], ['E', 'Use, or horn'], ['Left click', 'Punch or shoot'], ['Right click', 'Aim'],
  ['1  2  Q', 'Fists, pistol, swap'], ['R', 'Reload'], ['T', 'Start or stop fares'], ['C', 'Look behind'], ['V', 'Camera distance'], ['M', 'Map'], ['Esc', 'Pause'],
]

export function createMenu(game: Sandbox, city: CityMap, sky: Lighting, graphics: Graphics, resume: () => void) {
  const { save } = game, { settings } = save, box = document.createElement('div')
  box.className = 'menu'
  box.innerHTML = `
    <section class="title"><h1><img class="logo" src="${logo}" width="552" height="164" alt="Colombo Theft Auto"></h1><p>Drive, run and get into trouble in the middle of Sri Lanka’s capital.</p><nav><button type="button" data-go="play" class="main">Play</button><button type="button" data-go="Controls">Controls</button><button type="button" data-go="Settings">Settings</button></nav></section>
    <section class="pause" role="dialog" aria-modal="true" aria-label="Paused">
      <header><h2>Paused</h2><p class="sum"></p></header>
      <nav><button type="button" data-go="play">Resume</button>${tabs.map((t) => `<button type="button" data-go="${t}">${t}</button>`).join('')}</nav>
      <div class="pane"></div>
    </section>`
  document.body.append(box)
  const el = <T extends HTMLElement = HTMLElement>(s: string) => box.querySelector<T>(s)!
  const pane = el('.pane')
  let mode: 'title' | 'pause' | null = 'title', tab: Tab = 'Map', stop = () => {}

  // --- The big map ---------------------------------------------------------------------------------------------------

  const map = () => {
    pane.innerHTML = '<canvas tabindex="0" role="application" aria-label="Map of Colombo. Arrow keys move it, plus and minus zoom, Enter sets a destination."></canvas><ul class="legend"></ul><search class="find"><input type="search" placeholder="Find a place or street" aria-label="Find a place or street" autocomplete="off" spellcheck="false" enterkeyhint="go"><ul hidden></ul><p role="status" hidden></p></search><div class="tools"><button type="button" data-map="me">Where am I</button><button type="button" data-map="off">Remove pin</button></div>'
    const canvas = el<HTMLCanvasElement>('.pane canvas'), c = canvas.getContext('2d')!, { player } = game, density = Math.min(devicePixelRatio, 2)
    let w = 0, h = 0, x = player.x, z = player.z, scale = 0.42, due = 0, labels: ReturnType<typeof drawLabels> = [], panels: Rect[] = []
    const all = () => [...game.spots.blips, ...game.life.parties.blips, ...game.jobs.blips]
    const draw = () => {
      due = 0
      c.setTransform(density, 0, 0, density, 0, 0)
      c.fillStyle = paint.land
      c.fillRect(0, 0, w, h)
      c.translate(w / 2, h / 2)
      c.scale(scale, scale)
      c.translate(-x, -z)
      const rx = w / 2 / scale, rz = h / 2 / scale
      city.draw(c, 'map', paint, sheetFor(scale * density), [Math.max(x - rx, city.edge[0] - 1500), Math.max(z - rz, city.edge[1] - 750), Math.min(x + rx, city.edge[2] + 750), Math.min(z + rz, city.edge[3] + 250)])
      if (game.route.length) {
        c.beginPath()
        c.moveTo(player.x, player.z)
        for (const p of game.route) c.lineTo(p.x, p.z)
        c.lineCap = c.lineJoin = 'round'
        c.lineWidth = 4.5 / scale
        c.strokeStyle = ROUTE
        c.stroke()
      }
      c.setTransform(density, 0, 0, density, 0, 0)
      const at = (p: Point) => [w / 2 + (p.x - x) * scale, h / 2 + (p.z - z) * scale] as const
      const signed = [...all().map((b) => at(b)), ...(game.pin ? [at(game.pin)] : []), at(player)]
      if (names) labels = drawLabels(c, names, { w, h, x, z, scale }, [...panels, ...signed.map(([sx, sy]): Rect => [sx - 12, sy - 12, sx + 12, sy + 12])])
      for (const b of all()) stamp(c, b.icon, ...at(b), 10.5)
      if (game.pin) stamp(c, 'pin', ...at(game.pin), 12)
      const [px, py] = at(player)
      c.save()
      c.translate(px, py)
      c.rotate(player.heading)
      c.beginPath()
      c.moveTo(0, -13)
      c.lineTo(9, 10)
      c.lineTo(0, 5)
      c.lineTo(-9, 10)
      c.closePath()
      c.lineWidth = 3
      c.strokeStyle = '#14152a'
      c.stroke()
      c.fillStyle = '#fff'
      c.fill()
      c.restore()
    }
    const again = () => { due ||= requestAnimationFrame(draw) }
    const clampTo = () => { x = Math.min(city.edge[2], Math.max(city.edge[0], x)); z = Math.min(city.edge[3], Math.max(city.edge[1], z)); again() }
    const zoom = (by: number, ox = w / 2, oy = h / 2) => {
      const next = Math.min(3, Math.max(0.07, scale * by)), mx = x + (ox - w / 2) / scale, mz = z + (oy - h / 2) / scale
      x = mx - (ox - w / 2) / next
      z = mz - (oy - h / 2) / next
      scale = next
      clampTo()
    }
    /** The road next to a place: its middle may be out of reach of a tuk-tuk. */
    const beside = (p: Point) => { const { x, z } = game.roads.kerb(p); return { x, z } }
    const mark = (ox: number, oy: number) => {
      const p = { x: x + (ox - w / 2) / scale, z: z + (oy - h / 2) / scale }, near = all().find((b) => distance(b, p) * scale < 14)
      const named = labels.find(({ box }) => ox > box[0] && ox < box[2] && oy > box[1] && oy < box[3])?.place
      if (game.pin && distance(game.pin, p) * scale < 16) game.pin = null
      else game.pin = near ? { x: near.x, z: near.z } : named ? beside(named) : p
      game.plan()
      again()
    }
    const watch = new ResizeObserver(() => {
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = Math.round(w * density)
      canvas.height = Math.round(h * density)
      const home = canvas.getBoundingClientRect() // names keep clear of what lies on the map
      panels = ['.legend', '.find input', '.tools'].map((s) => el(s).getBoundingClientRect()).map((r) => [r.left - home.left, r.top - home.top, r.right - home.left, r.bottom - home.top])
      draw()
    })
    watch.observe(canvas)
    const fingers = new Map<number, [number, number]>()
    let moved = 0
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId)
      fingers.set(e.pointerId, [e.offsetX, e.offsetY])
      if (fingers.size === 1) moved = 0
    })
    canvas.addEventListener('pointermove', (e) => {
      const from = fingers.get(e.pointerId)
      if (!from) return
      const [dx, dy] = [e.offsetX - from[0], e.offsetY - from[1]], other = [...fingers].find(([id]) => id !== e.pointerId)?.[1]
      moved += Math.hypot(dx, dy)
      if (other) zoom(Math.hypot(e.offsetX - other[0], e.offsetY - other[1]) / Math.max(1, Math.hypot(from[0] - other[0], from[1] - other[1])), (e.offsetX + other[0]) / 2, (e.offsetY + other[1]) / 2)
      x -= dx / scale / fingers.size
      z -= dy / scale / fingers.size
      fingers.set(e.pointerId, [e.offsetX, e.offsetY])
      clampTo()
    })
    canvas.addEventListener('pointerup', (e) => { if (fingers.size === 1 && moved < 6) mark(e.offsetX, e.offsetY) })
    for (const end of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(end, (e) => fingers.delete(e.pointerId))
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0016), e.offsetX, e.offsetY) }, { passive: false })
    canvas.addEventListener('keydown', (e) => {
      const step = 60 / scale, go: Record<string, () => void> = { ArrowUp: () => (z -= step), ArrowDown: () => (z += step), ArrowLeft: () => (x -= step), ArrowRight: () => (x += step), Equal: () => zoom(1.3), Minus: () => zoom(1 / 1.3), Enter: () => mark(w / 2, h / 2) }
      if (!go[e.code]) return
      e.preventDefault()
      e.stopPropagation()
      go[e.code]()
      clampTo()
    })
    const show = (p: Point) => { x = p.x; z = p.z; scale = Math.max(scale, 0.8); clampTo() }
    el('[data-map=me]').onclick = () => show(player)
    el('[data-map=off]').onclick = () => { game.pin = null; game.plan(); again() }

    const find = el<HTMLInputElement>('.find input'), list = el('.find ul'), none = el('.find p')
    let hits: Hit[] = [], chosen = 0
    const pick = (hit: Hit) => {
      find.value = hit.name
      list.hidden = none.hidden = true
      hits = []
      game.pin = hit.kind === 'Street' ? { x: hit.x, z: hit.z } : beside(hit)
      game.plan()
      scale = Math.max(scale, 1.1)
      show(hit)
      canvas.focus({ preventScroll: true }) // puts a phone's keyboard away
    }
    const far = (p: Point) => { const d = distance(p, player); return d < 950 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km` }
    const look = () => {
      hits = names?.search(find.value, player) ?? []
      chosen = 0
      list.replaceChildren(...hits.map((hit, i) => {
        const row = document.createElement('li'), button = document.createElement('button'), name = document.createElement('span'), facts = document.createElement('small')
        name.textContent = hit.name
        facts.textContent = `${hit.kind}, ${far(hit)}`
        button.type = 'button'
        button.append(name, facts)
        button.classList.toggle('chosen', !i)
        button.onclick = () => pick(hit)
        row.append(button)
        return row
      }))
      list.hidden = !hits.length
      none.hidden = !!hits.length || !find.value.trim()
      none.textContent = names ? 'Nothing here has that name.' : 'The names have not loaded.'
    }
    find.oninput = look
    find.onfocus = () => { if (find.value) { find.select(); look() } }
    find.onkeydown = (e) => {
      const by = { ArrowDown: 1, ArrowUp: -1 }[e.code]
      if (by && hits.length) {
        chosen = (chosen + by + hits.length) % hits.length
        ;[...list.querySelectorAll('button')].forEach((b, i) => b.classList.toggle('chosen', i === chosen))
        list.children[chosen].scrollIntoView({ block: 'nearest' })
      } else if (e.key === 'Enter' && hits.length) pick(hits[chosen])
      else return
      e.preventDefault()
    }
    canvas.addEventListener('pointerdown', () => { list.hidden = none.hidden = true })
    if (!names) void naming.then(() => { if (canvas.isConnected) { draw(); if (find.value) look() } })

    const kinds = [...new Set(all().map((b) => b.icon))].filter((k) => k !== 'gate') as Icon[], legend = el('.legend')
    for (const icon of kinds) {
      const row = document.createElement('li'), button = document.createElement('button'), sign = document.createElement('canvas')
      sign.width = sign.height = 52
      const s = sign.getContext('2d')!
      s.scale(2, 2)
      stamp(s, icon, 13, 13, 10)
      button.type = 'button'
      button.append(sign, signs[icon].label)
      let n = 0
      // Every click shows the next one, nearest first.
      button.onclick = () => { const list = all().filter((b) => b.icon === icon).sort((a, b) => distance(a, player) - distance(b, player)); if (list.length) show(list[n++ % list.length]) }
      row.append(button)
      legend.append(row)
    }
    stop = () => { watch.disconnect(); cancelAnimationFrame(due) }
  }

  // --- The rest ------------------------------------------------------------------------------------------------------

  const jobs = () => {
    const { done, best } = save.progress
    pane.innerHTML = `<div class="scroll"><h3>Jobs</h3><ul class="jobs">${(Object.keys(catalogue) as JobId[]).map((id) => {
      const { title, brief, pay } = catalogue[id], n = done[id] ?? 0
      return `<li><div><h4>${title}</h4><p>${brief}</p><p class="facts"><span>${pay}</span>${n ? `<span>Done ${n} ${n === 1 ? 'time' : 'times'}</span>` : ''}${id === 'race' && best ? `<span>Best ${clock(best)}</span>` : ''}</p></div><button type="button" data-job="${id}">Set destination</button></li>`
    }).join('')}</ul></div>`
    for (const button of pane.querySelectorAll<HTMLButtonElement>('[data-job]')) button.onclick = () => {
      const at = game.jobs.starts.find((s) => s.id === button.dataset.job)!
      game.pin = { x: at.x, z: at.z }
      game.plan()
      open('pause', 'Map')
    }
  }
  const options = () => {
    const slider = (id: 'volume' | 'look', label: string, min: number, max: number) => `<label class="row"><span>${label}</span><input type="range" min="${min}" max="${max}" step="0.05" value="${settings[id]}" data-set="${id}"></label>`
    const toggle = (id: 'muted' | 'voices' | 'invert' | 'radar' | 'speed', label: string, flip = false) => `<label class="row"><span>${label}</span><input type="checkbox" role="switch" ${settings[id] !== flip ? 'checked' : ''} data-set="${id}"></label>`
    const pick = (id: string, label: string, list: readonly string[], now: string) => `<div class="row" role="group" aria-label="${label}"><span>${label}</span><span class="choice">${list.map((v) => `<button type="button" data-${id}="${v}" aria-pressed="${v === now}">${v}</button>`).join('')}</span></div>`
    pane.innerHTML = `<div class="scroll"><h3>Settings</h3>
      ${toggle('muted', 'Sound', true)}${slider('volume', 'Volume', 0, 1)}${toggle('voices', 'Voices')}
      <div class="row crate"><span>Music at the parties<small role="status"></small></span><span class="choice"><button type="button" data-crate="put">Add your own</button><button type="button" data-crate="empty">Remove mine</button></span><input type="file" accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.opus" multiple hidden></div>
      ${slider('look', 'Look speed', 0.3, 2.5)}${toggle('invert', 'Look up and down the other way')}${toggle('radar', 'Minimap')}${toggle('speed', 'Speedometer')}
      ${pick('captions', 'Captions', captions, settings.captions)}${pick('time', 'Time of day', times, sky.name)}${pick('weather', 'Weather', skies, sky.weather.mode)}${pick('level', 'Graphics', levels, graphics.quality)}
      <div class="row"><span>Full screen</span><button type="button" data-full>${document.fullscreenElement ? 'Leave' : 'Enter'}</button></div>
      <div class="row"><span>Money, ammunition and records</span><button type="button" data-wipe>Delete</button></div></div>`
    for (const input of pane.querySelectorAll<HTMLInputElement>('[data-set]')) input.oninput = () => {
      const id = input.dataset.set as 'volume' | 'look' | 'muted' | 'voices' | 'invert' | 'radar' | 'speed'
      if (id === 'volume' || id === 'look') settings[id] = Number(input.value)
      else settings[id] = id === 'muted' ? !input.checked : input.checked
      game.sound.volume = settings.volume
      game.sound.muted = settings.muted
      game.sound.voices = settings.voices
      save.write()
    }
    const { crate } = game.sound, says = el('.crate small'), file = el<HTMLInputElement>('.crate input'), put = el<HTMLButtonElement>('[data-crate=put]'), empty = el<HTMLButtonElement>('[data-crate=empty]')
    const tell = (more = '') => {
      const { length } = crate.files
      says.textContent = more + (length ? `Yours: ${crate.files.map((f) => f.name).slice(0, 2).join(', ')}${length > 2 ? ` and ${length - 2} more` : ''}` : 'The game’s own sets. You can play your music files instead. They stay on this device.')
      put.textContent = length ? 'Change' : 'Add your own'
      empty.hidden = !length
    }
    tell()
    void crate.ready.then(() => tell())
    put.onclick = () => file.click()
    file.onchange = async () => {
      if (!file.files?.length) return
      put.disabled = true
      says.textContent = 'One moment…'
      const { bad, stays } = await crate.put([...file.files])
      file.value = ''
      put.disabled = false
      tell(bad ? `${bad === 1 ? 'One file does' : `${bad} files do`} not play in this browser. ` : stays ? '' : 'Too big to keep: add it again next time. ')
    }
    empty.onclick = async () => { await crate.empty(); tell() }
    const press = (attribute: string, does: (value: string) => void) => { for (const button of pane.querySelectorAll<HTMLButtonElement>(`[data-${attribute}]`)) button.onclick = () => { does(button.getAttribute(`data-${attribute}`)!); for (const b of pane.querySelectorAll(`[data-${attribute}]`)) b.ariaPressed = String(b === button) } }
    press('captions', (v) => { settings.captions = v as typeof settings.captions; save.write() })
    press('time', (v) => sky.pick(v as (typeof times)[number]))
    press('weather', (v) => { settings.weather = v; sky.weather.pick(v as Sky, true); save.write() })
    press('level', (v) => { settings.quality = v; graphics.pick(v as (typeof levels)[number]); save.write() })
    el('[data-full]').onclick = async (e) => {
      const button = e.currentTarget as HTMLButtonElement
      await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => {})
      button.textContent = document.fullscreenElement ? 'Leave' : 'Enter'
    }
    const wipe = el('[data-wipe]')
    let sure = false
    wipe.onclick = () => {
      if (!sure) { sure = true; wipe.textContent = 'Press again to delete for good'; return }
      save.restart()
      sum()
      wipe.textContent = 'Deleted'
      ;(wipe as HTMLButtonElement).disabled = true
    }
  }
  const controls = () => {
    pane.innerHTML = `<div class="scroll"><h3>Controls</h3><dl class="keys">${keys.map(([key, does]) => `<div><dt>${key.split('  ').map((k) => `<kbd>${k}</kbd>`).join('')}</dt><dd>${does}</dd></div>`).join('')}</dl>
      <p class="thumbs-only">Left thumb steers and walks. Slide anywhere else to look around. Tap the box at the top to use what it offers.</p>
      <h3>The helicopter</h3><p>Helicopters wait on the pads marked on the map. Get in with F. <kbd>Space</kbd> goes up and <kbd>Shift</kbd> comes down, <kbd>W</kbd> and <kbd>S</kbd> fly forward and back, <kbd>A</kbd> and <kbd>D</kbd> turn. Let go of everything and it hovers. You can land on open ground and on roofs, and only get out once it stands. With thumbs, the stick flies it and Up and Down do the rest.</p>
      <h3>The police</h3><p>Someone has to see what you did and phone it in. If they do, you get stars. One or two and officers try to arrest you, from three on they shoot. Get out of their sight and the stars flash. Stay hidden until they are gone.</p></div>`
  }
  const about = () => {
    pane.innerHTML = `<div class="scroll"><h3>Credits</h3><p>Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>, <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noreferrer">Overture Maps</a>, Google, Microsoft. <a href="./credits.html" target="_blank">Models, sounds and more</a></p><p>Vehicles build on models by Hariharan, Daniel Zhabotinsky, ProPolyModels, own.guest, idth006 and Silas6. People are by Quaternius. The music at the parties is by Roa Music, Allerlei von Nicolai, Punch Deck, Surf House Productions, Alexander Nakarada, Alwin Brauns, Beat Mekanik, LiQWYD and Admiral Bob, mixed for the game. The typefaces are Archivo by Omnibus-Type and Noto Sans Sinhala by Google.</p></div>`
  }
  const sum = () => { const { cash, bank } = save.progress; el('.sum').innerHTML = `<span>Bank LKR ${bank.toLocaleString('en-US')}</span><span>Cash LKR ${cash.toLocaleString('en-US')}</span>` }
  const views: Record<Tab, () => void> = { Map: map, Jobs: jobs, Settings: options, Controls: controls, Credits: about }

  const open = (next: 'title' | 'pause', to: Tab = 'Map') => {
    stop()
    stop = () => {}
    mode = next
    tab = to
    box.hidden = false
    box.dataset.mode = next
    document.documentElement.classList.add('paused')
    if (next === 'title') return
    game.sound.hush()
    sum()
    views[tab]()
    for (const b of box.querySelectorAll<HTMLElement>('.pause nav button')) b.ariaCurrent = b.dataset.go === tab ? 'page' : null
    el('.pause h2').textContent = started ? 'Paused' : 'Menu'
    el('.pause [data-go=play]').textContent = started ? 'Resume' : 'Play'
    const now = el(`.pause [data-go=${tab}]`)
    now.focus({ preventScroll: true })
    now.scrollIntoView({ block: 'nearest', inline: 'center' }) // the tabs scroll sideways on a phone
  }
  const close = () => {
    if (!mode) return
    stop()
    stop = () => {}
    mode = null
    started = true
    pane.replaceChildren()
    box.hidden = true
    document.documentElement.classList.remove('paused')
    resume()
  }
  let started = false
  box.addEventListener('click', (e) => {
    const go = (e.target as HTMLElement).closest<HTMLElement>('[data-go]')?.dataset.go
    if (go === 'play') close()
    else if (go) open('pause', go as Tab)
  })
  addEventListener('keydown', (e) => {
    if (!mode || loader.on || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.target instanceof HTMLInputElement && e.target.type === 'search' && (e.code !== 'Escape' || e.target.value)) { // M and P are letters here, and Escape empties the box first
      if (e.code !== 'Escape') return
      e.target.value = ''
      e.target.dispatchEvent(new Event('input'))
      e.preventDefault()
      e.stopImmediatePropagation()
      return
    }
    if (e.code === 'Escape' || e.code === 'KeyP' || (e.code === 'KeyM' && tab === 'Map')) {
      if (mode === 'title' || e.repeat) return
      if (started) close()
      else open('title')
      e.stopImmediatePropagation()
    } else if (mode === 'title' && e.code === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) close()
    else if (mode === 'pause' && (e.code === 'ArrowDown' || e.code === 'ArrowUp') && document.activeElement?.parentElement?.matches('.pause nav')) {
      const list = [...box.querySelectorAll<HTMLElement>('.pause nav button')], i = list.indexOf(document.activeElement as HTMLElement)
      list[(i + (e.code === 'ArrowDown' ? 1 : list.length - 1)) % list.length].focus()
      e.preventDefault()
    }
  }, { capture: true })
  open('title')
  return { open, close, get mode() { return mode } }
}
