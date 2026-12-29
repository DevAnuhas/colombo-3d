/** Names on the big map. The better known go first, and whatever would land on top of another is left out until one zooms in. */
import type { Names, Place, Street } from '../names'

export interface View { w: number; h: number; x: number; z: number; scale: number }
type Box = [x0: number, y0: number, x1: number, y1: number]
type Style = { font: string; size: number; ink: string }

const FACE = '"Archivo Variable", "Noto Sans Sinhala Variable", sans-serif', HALO = '#1a1b30'
const PLACES: Style[] = [
  { font: `800 17px ${FACE}`, size: 17, ink: '#ffc23d' },
  { font: `720 14.5px ${FACE}`, size: 14.5, ink: '#ffffff' },
  { font: `640 13.5px ${FACE}`, size: 13.5, ink: '#f0eff6' },
  { font: `580 13px ${FACE}`, size: 13, ink: '#d6d8ea' },
  { font: `540 12.5px ${FACE}`, size: 12.5, ink: '#c2c5dc' },
]
const STREETS: Style[] = [{ font: `540 12px ${FACE}`, size: 12, ink: '#c9cbdd' }, { font: `580 12.5px ${FACE}`, size: 12.5, ink: '#dcddea' }, { font: `640 13px ${FACE}`, size: 13, ink: '#f3f2f7' }]
const TINTS: Record<string, string> = { Park: '#a5dba0', Lake: '#8fd0ea', 'Railway station': '#a9c4ff', 'Bus station': '#a9c4ff', Hospital: '#ff9ea6' }
/** Pixels to the metre from which a tier shows. */
const FROM = [0, 0, 0.4, 1, 1.75], STREET_FROM = [1.2, 0.62, 0.34], AREAS_TO = 1.3
const REPEAT = 420, BESIDE = 160 // pixels between two names of one street, and what is laid out beyond the edge so that names stay put as the map moves

const widths = new Map<string, number>()
const wide = (c: CanvasRenderingContext2D, text: string) => {
  const key = c.font + text
  let w = widths.get(key)
  if (w === undefined) widths.set(key, (w = c.measureText(text).width))
  return w
}
/** Long names take two lines, broken as evenly as their words allow. */
const broken = (name: string) => {
  if (name.length < 19) return [name]
  const words = name.split(' ')
  let best = [name], least = Infinity
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')], most = Math.max(lines[0].length, lines[1].length)
    if (most < least) { least = most; best = lines }
  }
  return best
}

/** Draws in pixels of the canvas. `taken` is where the signs and the panels are. Gives back where each place's name ended up, for clicks. */
export function drawLabels(c: CanvasRenderingContext2D, names: Names, { w, h, x, z, scale }: View, taken: Box[]) {
  const boxes = [...taken], spots: { place: Place; box: Box }[] = []
  const free = (b: Box) => boxes.every((o) => b[0] >= o[2] || b[2] <= o[0] || b[1] >= o[3] || b[3] <= o[1])
  const write = (text: string, px: number, py: number, ink: string) => {
    c.strokeText(text, px, py)
    c.fillStyle = ink
    c.fillText(text, px, py)
  }
  const dress = ({ font }: Style) => { c.font = font }
  c.save()
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.lineWidth = 3.6
  c.strokeStyle = HALO

  const places = (tier: number) => {
    if (scale < FROM[tier] || (!tier && scale > AREAS_TO)) return
    const style = PLACES[tier], high = style.size * 1.16
    dress(style)
    for (const place of names.places) {
      if (place.tier !== tier) continue
      const px = w / 2 + (place.x - x) * scale, py = h / 2 + (place.z - z) * scale
      if (px < -BESIDE || py < -BESIDE || px > w + BESIDE || py > h + BESIDE) continue
      const lines = broken(place.name), across = Math.max(...lines.map((l) => wide(c, l))), tall = high * lines.length
      // An area's name lies about its middle. Everything else has a dot, with its name wherever there is room beside it.
      const tries: [left: number, top: number, align: CanvasTextAlign][] = tier
        ? [[px - across / 2, py + 5, 'center'], [px + 7, py - tall / 2, 'left'], [px - 7 - across, py - tall / 2, 'right'], [px - across / 2, py - 5 - tall, 'center']]
        : [0, -22, 22, -44, 44].map((by) => [px - across / 2, py - tall / 2 + by, 'center'])
      for (const [left, top, align] of tries) {
        const box: Box = [left - 3, top - 1, left + across + 3, top + tall + 1]
        if (!free(box) || (tier && !free([px - 3, py - 3, px + 3, py + 3]))) continue
        boxes.push(box)
        const ink = TINTS[place.kind] ?? style.ink
        if (tier) {
          boxes.push([px - 4, py - 4, px + 4, py + 4])
          spots.push({ place, box: [Math.min(box[0], px - 6), Math.min(box[1], py - 6), Math.max(box[2], px + 6), Math.max(box[3], py + 6)] })
          c.beginPath()
          c.arc(px, py, 3, 0, 7)
          c.lineWidth = 2.5
          c.stroke()
          c.lineWidth = 3.6
          c.fillStyle = ink
          c.fill()
        }
        c.textAlign = align
        const tx = align === 'center' ? left + across / 2 : align === 'left' ? left : left + across
        lines.forEach((l, i) => write(l, tx, top + high * (i + 0.5), ink))
        break
      }
    }
  }

  /** Along the street, where it is straight enough to carry its name. */
  const along = ({ name, lines }: Street, style: Style) => {
    const need = wide(c, name) + 14, written: [number, number][] = []
    for (const line of lines) {
      const at = [0]
      for (let i = 2; i < line.length; i += 2) at.push(at[at.length - 1] + Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]) * scale)
      const total = at[at.length - 1]
      if (total < need) continue
      const point = (d: number) => {
        let k = 1
        while (k < at.length - 1 && at[k] < d) k++
        const t = (d - at[k - 1]) / (at[k] - at[k - 1] || 1), mx = line[k * 2 - 2] + (line[k * 2] - line[k * 2 - 2]) * t, mz = line[k * 2 - 1] + (line[k * 2 + 1] - line[k * 2 - 1]) * t
        return [w / 2 + (mx - x) * scale, h / 2 + (mz - z) * scale]
      }
      for (let from = 0, step = Math.max(18, need / 4); from + need <= total; from += step) {
        const [mx, my] = point(from + need / 2)
        if (written.some((p) => Math.hypot(p[0] - mx, p[1] - my) < REPEAT)) continue
        const [ax, ay] = point(from), [bx, by] = point(from + need), chord = Math.hypot(bx - ax, by - ay)
        if (chord < need * 0.985 || Math.abs((mx - ax) * (by - ay) - (my - ay) * (bx - ax)) / chord > 4) continue
        if (mx < -BESIDE || my < -BESIDE || mx > w + BESIDE || my > h + BESIDE) { // out of sight, but counted, so that the ones in sight stay put
          written.push([mx, my])
          from += REPEAT - step
          continue
        }
        // Squares along the text stand in for a box that lies at an angle.
        const half = style.size * 0.55, n = Math.ceil(need / (half * 2)), squares = Array.from({ length: n }, (_, i): Box => {
          const t = (i + 0.5) / n, sx = ax + (bx - ax) * t, sy = ay + (by - ay) * t
          return [sx - half, sy - half, sx + half, sy + half]
        })
        if (!squares.every(free)) continue
        boxes.push(...squares)
        written.push([mx, my])
        let lie = Math.atan2(by - ay, bx - ax)
        if (lie > Math.PI / 2 || lie <= -Math.PI / 2) lie += Math.PI
        c.save()
        c.translate((ax + bx) / 2, (ay + by) / 2)
        c.rotate(lie)
        write(name, 0, 0.5, style.ink)
        c.restore()
        from += REPEAT - step
      }
    }
  }
  const streets = (rank: number) => {
    if (scale < STREET_FROM[rank]) return
    dress(STREETS[rank])
    c.textAlign = 'center'
    const [rx, rz] = [(w / 2 + BESIDE) / scale, (h / 2 + BESIDE) / scale]
    for (const street of names.streets) if (street.rank === rank && street.box[0] < x + rx && street.box[2] > x - rx && street.box[1] < z + rz && street.box[3] > z - rz) along(street, STREETS[rank])
  }

  const apart = scale > 0.3 // from far away the areas matter most
  places(apart ? 1 : 0)
  places(apart ? 0 : 1)
  streets(2)
  places(2)
  streets(1)
  places(3)
  streets(0)
  places(4)
  c.restore()
  return spots
}
