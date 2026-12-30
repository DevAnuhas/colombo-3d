// Bus routes -> data/work/scene.json. overrides/buses.csv says by which junctions a route goes, there and back; this finds the way on
// the streets that buses can take in the game, legal turns and one-way streets included, and turns round at the ends. A route that
// goes on outside the map turns round near its edge. Without `back` a route comes back the way it went.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url)), file = `${root}data/work/scene.json`
const SNAP = 45, FAR = 200 // metres from a junction within which a street counts as passing it, at first and at the most
const DEAR = [2.4, 1.15, 1] // buses keep to main roads: what a metre costs by rank
const lines = (name) => {
  const [head, ...rows] = readFileSync(`${root}pipeline/overrides/${name}.csv`, 'utf8').trim().split(/\r?\n/).map((row) => row.split(','))
  return rows.map((row) => Object.fromEntries(head.map((key, i) => [key, row[i] ?? ''])))
}
/** Metres east and south of the origin. Close enough over a city to find a junction. */
const metres = (lat, lng) => [(lng - 79.845) * 110480, (6.927 - lat) * 110580]

globalThis.document = { createElement: () => ({ getContext: () => null }) }
const load = async (path) => (await runnerImport(`${root}web/src/${path}`, { configFile: false, logLevel: 'error' })).module
const { Traffic } = await load('street/Traffic.ts'), { Collision } = await load('ride/Collision.ts')
const scene = JSON.parse(readFileSync(file, 'utf8'))
delete scene.buses
const traffic = new Traffic(scene, new Collision()), bus = traffic.fleet.find((k) => k.name === 'ctb-bus'), { open } = traffic.routes[traffic.fleet.indexOf(bus)]
const ways = traffic.edges.flatMap((edge) => [{ edge, forward: true }, { edge, forward: false }]).filter((w) => open.has(traffic.key(w)))
const code = ({ edge, forward }) => edge.index * 2 + (forward ? 0 : 1), byCode = new Map(ways.map((w) => [code(w), w]))
const onward = new Map(ways.map((w) => [code(w), traffic.onward(bus, w).map(code).filter((c) => byCode.has(c))]))

/** Metres from a point to a street. */
function gap({ edge: { pts } }, x, z) {
  let best = Infinity
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], t = Math.min(1, Math.max(0, ((x - pts[i]) * dx + (z - pts[i + 1]) * dz) / (dx * dx + dz * dz || 1)))
    best = Math.min(best, Math.hypot(pts[i] + dx * t - x, pts[i + 1] + dz * t - z))
  }
  return best
}
const spots = new Map(lines('junctions').map(({ name, lat, lng }) => {
  const [x, z] = metres(+lat, +lng), near = ways.map((w) => [code(w), gap(w, x, z), w.edge.rank]).filter(([, d]) => d < FAR), least = Math.min(...near.map(([, d, rank]) => d + (rank ? 0 : 60)))
  if (!near.length) throw new Error(`no street for buses at ${name}`)
  return [name, new Set(near.filter(([, d, rank]) => (rank || least > 60) && d < Math.max(SNAP, least + 15)).map(([c]) => c))]
}))

/** Cheapest run of ways from any of `from` to any of `goal`; `from` maps a way to the path that got there. Turn bans look one way further back. */
function run(from, goal) {
  const done = new Map(), queue = [...from].map(([c, { cost, path }]) => ({ c, cost, prev: path.at(-2), up: null, path })), arrived = new Map()
  let limit = Infinity
  while (queue.length) {
    let k = 0
    for (let i = 1; i < queue.length; i++) if (queue[i].cost < queue[k].cost) k = i
    const step = queue[k]
    queue[k] = queue.at(-1)
    queue.pop()
    const id = `${step.prev},${step.c}`
    if (done.has(id)) continue
    if (step.cost > limit) break
    done.set(id, step)
    if (goal.has(step.c) && !arrived.has(step.c)) {
      arrived.set(step.c, step)
      limit = Math.min(limit, step.cost + 400) // the nearest way through a junction need not be the one that leads on
    }
    for (const next of onward.get(step.c)) {
      if (traffic.banned.has(`${step.prev >> 1},${step.c >> 1},${next >> 1}`) || done.has(`${step.c},${next}`)) continue
      const { edge } = byCode.get(next)
      queue.push({ c: next, cost: step.cost + edge.length * DEAR[edge.rank], prev: step.c, up: step })
    }
  }
  const out = new Map()
  for (const [c, end] of arrived) {
    const tail = []
    let s = end
    for (; s.up; s = s.up) tail.push(s.c)
    out.set(c, { cost: end.cost, path: [...s.path, ...tail.reverse()] })
  }
  return out
}

const length = (list) => list.reduce((sum, c) => sum + byCode.get(c).edge.length, 0)
scene.buses = []
for (const { number, from, from_si, to, to_si, run: by, via, back } of lines('buses')) {
  const out = via.split(' > '), home = back ? back.split(' > ') : out.toReversed(), stops = [...out, ...home]
  for (const name of stops) if (!spots.has(name)) throw new Error(`${number}: overrides/junctions.csv has no ${name}`)
  let best = null, stuck = 0
  // Round and back to where it began: try every way through the first junction.
  for (const first of spots.get(stops[0])) {
    let at = new Map([[first, { cost: 0, path: [first] }]])
    let i = 1
    for (; i < stops.length && at.size; i++) at = run(at, spots.get(stops[i]))
    stuck = Math.max(stuck, at.size ? i : i - 1)
    const end = run(at, new Set([first])).get(first)
    if (end && (!best || end.cost < best.cost)) best = end
  }
  if (!best) throw new Error(`${number}: no way on from ${stops[stuck - 1]} to ${stops[stuck] ?? stops[0]}`)
  const loop = best.path.slice(0, -1)
  scene.buses.push({ number, ends: [[from, from_si], [to, to_si]], run: by, ways: loop })
  console.log(`bus ${number.padStart(3)} ${from} - ${to}: ${(length(loop) / 1000).toFixed(1)} km round, ${loop.length} ways, ${((100 * length(loop.filter((c) => byCode.get(c).edge.rank === 0))) / length(loop)).toFixed(0)}% on side streets, ${loop.length - new Set(loop).size} taken twice`)
}
const covered = new Set(scene.buses.flatMap((b) => b.ways.map((c) => c >> 1)))
writeFileSync(file, JSON.stringify(scene))
console.log(`buses: ${scene.buses.length} routes on ${(length([...covered].map((r) => (byCode.has(r * 2) ? r * 2 : r * 2 + 1))) / 1000).toFixed(1)} km of street`)
