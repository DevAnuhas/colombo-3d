/** What places and streets are called, for the map, its search and the line that says where one is. */
import { distance, type Point } from './game/Roads'
import url from './names.json?url'

/** The lower the tier, the further out the map shows it: 0 areas, 1 landmarks, down to 4, shops and food. */
export interface Place extends Point { name: string; kind: string; tier: number }
export interface Street { name: string; rank: number; lines: number[][]; box: [x0: number, z0: number, x1: number, z1: number] }
export interface Hit extends Point { name: string; kind: string }

/** Letters and digits only, without accents, so that "cafe" finds "Café" and "st michaels" finds "St Michael's". */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** The nearest point of a line to `p`. */
const closest = (line: number[], p: Point) => {
  let best = { x: line[0], z: line[1] }, far = Infinity
  for (let i = 2; i < line.length; i += 2) {
    const [ax, az] = [line[i - 2], line[i - 1]], dx = line[i] - ax, dz = line[i + 1] - az
    const t = Math.min(1, Math.max(0, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz || 1))), at = { x: ax + dx * t, z: az + dz * t }, d = distance(at, p)
    if (d < far) { far = d; best = at }
  }
  return { ...best, far }
}

export class Names {
  readonly places: Place[]
  readonly streets: Street[]
  private readonly index: { words: string; kind: string; place?: Place; street?: Street }[]
  constructor(data: { places: [string, string, number, number, number][]; streets: [string, number, ...number[][]][] }) {
    this.places = data.places.map(([name, kind, tier, x, z]) => ({ name, kind, tier, x, z }))
    this.streets = data.streets.map(([name, rank, ...lines]) => {
      const xs = lines.flatMap((l) => l.filter((_, i) => i % 2 === 0)), zs = lines.flatMap((l) => l.filter((_, i) => i % 2))
      return { name, rank, lines, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] }
    })
    this.index = [
      ...this.places.map((place) => ({ words: ` ${plain(place.name)}`, kind: ` ${plain(place.kind)}`, place })),
      ...this.streets.map((street) => ({ words: ` ${plain(street.name)}`, kind: ' street road', street })),
    ]
  }

  /** Every word typed has to start a word of the name, or of what it is: "hotel" lists hotels, nearest first. */
  search(typed: string, from: Point, most = 8): Hit[] {
    const query = plain(typed), words = query.split(' ')
    if (!query) return []
    const hits: (Hit & { order: number })[] = []
    for (const { words: name, kind, place, street } of this.index) {
      if (!words.every((w) => name.includes(` ${w}`) || kind.includes(` ${w}`))) continue
      const named = words.every((w) => name.includes(` ${w}`)), whole = name === ` ${query}`, starts = name.startsWith(` ${query}`)
      const at = place ?? street!.lines.map((l) => closest(l, from)).reduce((a, b) => (b.far < a.far ? b : a))
      // Somebody who types a kind of place wants one nearby, the better known the further, and somebody who types a name wants the best known.
      const order = kind.startsWith(` ${query}`) ? distance(at, from) + 900 * (place?.tier ?? 3) : 1e5 * (whole ? 1 : starts ? 2 : named ? 3 : 4) + 1e4 * (place?.tier ?? 3.5 - street!.rank) + distance(at, from)
      hits.push({ name: (place ?? street)!.name, kind: place?.kind ?? 'Street', x: at.x, z: at.z, order })
    }
    return hits.sort((a, b) => a.order - b.order).slice(0, most)
  }

  /** The street one is on. */
  streetAt(p: Point, within = 13) {
    let name: string | null = null
    for (const { box, lines, name: called } of this.streets) {
      if (p.x < box[0] - within || p.x > box[2] + within || p.z < box[1] - within || p.z > box[3] + within) continue
      for (const line of lines) {
        const { far } = closest(line, p)
        if (far < within) { within = far; name = called }
      }
    }
    return name
  }

  /** The landmark one is at. */
  landmarkAt(p: Point, within = 85) {
    let best: Place | null = null
    for (const place of this.places) if (place.tier === 1 || place.tier === 2) {
      const d = distance(place, p)
      if (d < within) { within = d; best = place }
    }
    return best?.name ?? null
  }
}

/** Not worth waiting for: the game starts without them. */
export let names: Names | null = null
export const naming = fetch(url).then(async (r) => { if (r.ok) names = new Names(await r.json()) }).catch(() => {})
