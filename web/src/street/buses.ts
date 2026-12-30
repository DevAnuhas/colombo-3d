/** What a bus shows: its route on the board, and the colours of whoever runs it. */
import type { Line } from './scene'

/** Body, stripe and lettering. The first is the red of the Transport Board, whose buses are painted already. */
export const LIVERIES: [body: string, stripe: string][] = [['#b8141b', '#1c2c80'], ['#e8ebec', '#1f5fae'], ['#dfe9f2', '#c22a2f'], ['#eef0ea', '#1c7a4b'], ['#7fb2dd', '#f2f4f5'], ['#f0efe9', '#d9731a'], ['#e9eaec', '#5a2d86']]
export const NO_LINE = 255

/** Route and livery as a colour, as that is what stays with a vehicle wherever it goes. */
export const busColor = (line: number, livery: number) => `#${[line, livery, 255].map((v) => v.toString(16).padStart(2, '0')).join('')}`
export const busOf = (color: string) => ({ line: parseInt(color.slice(1, 3), 16), livery: parseInt(color.slice(3, 5), 16) % 255 })
/** The `i`th bus on the road. It keeps its owner for as long as it serves a line. */
export const liveryOf = ({ run }: Line, i: number) => (run === 'sltb' || (run === 'both' && i % 3 === 0) ? 0 : 1 + ((i * 5 + 2) % (LIVERIES.length - 1)))
/** What people call it. */
export const lineName = ({ number, ends: [[from], [to]] }: Line) => `${number} ${from} – ${to}`

const WIDE = 512, HIGH = 86 // as in pipeline/models/bus.py
/** The boards of all lines, one above the other. */
export async function boards(lines: Line[]) {
  const canvas = document.createElement('canvas'), rows = Math.max(1, lines.length), c = canvas.getContext('2d')!, sinhala = '"Noto Sans Sinhala Variable", "Noto Sans Sinhala", "Iskoola Pota", sans-serif'
  canvas.width = WIDE
  canvas.height = HIGH * rows
  await document.fonts?.load(`700 40px ${sinhala}`, 'මහරගම').catch(() => {})
  c.fillStyle = '#14161a'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.textBaseline = 'middle'
  lines.forEach(({ number, ends }, row) => {
    const fit = (text: string, weight: string, size: number, family: string, x: number, y: number, room: number, color: string) => {
      c.font = `${weight} ${size}px ${family}`
      const wide = c.measureText(text).width
      if (wide > room) c.font = `${weight} ${Math.floor((size * room) / wide)}px ${family}`
      c.fillStyle = color
      c.fillText(text, x, y)
    }
    const y = row * HIGH
    c.save()
    c.beginPath()
    c.rect(0, y, WIDE, HIGH)
    c.clip()
    c.textAlign = 'center'
    fit(number, '800', 76, 'Arial, sans-serif', 72, y + HIGH / 2 + 3, 128, '#ffd84a')
    c.fillStyle = '#ffd84a'
    c.fillRect(146, y + 10, 3, HIGH - 20)
    c.textAlign = 'left'
    fit(ends.map(([, si]) => si).join(' - '), '700', 36, sinhala, 162, y + 26, WIDE - 174, '#fdfdf6')
    fit(ends.map(([en]) => en.toUpperCase()).join(' - '), '700', 29, 'Arial, sans-serif', 162, y + 64, WIDE - 174, '#fdfdf6')
    c.restore()
  })
  return { canvas, rows }
}
