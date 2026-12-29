/** The helicopter, built in code: a cabin one can look into, a boom, skids and two rotors. It fits in with the models that load, see render/models. */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry, DataTexture, ExtrudeGeometry, Matrix4, MeshStandardMaterial, NearestFilter, Shape, SphereGeometry, SRGBColorSpace, TubeGeometry, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { VehicleModel } from './models'

type P3 = [number, number, number]
/** Colour, how much of the owner's paint shows, roughness and metal. */
const finishes = {
  paint: ['#ffffff', 1, 0.3, 0], white: ['#e8ebed', 0, 0.3, 0], stripe: ['#d9a62e', 0, 0.35, 0.2], trim: ['#1c2027', 0, 0.55, 0], metal: ['#8b929b', 0, 0.38, 0.75], soot: ['#2a2826', 0, 0.8, 0.3],
  seat: ['#4a3528', 0, 0.75, 0], glass: ['#0d1a22', 0, 0.06, 0.1], lamp: ['#fff4dc', 0, 0.2, 0], port: ['#ff2a1c', 0, 0.3, 0], starboard: ['#22e05a', 0, 0.3, 0], tip: ['#f2c230', 0, 0.5, 0],
} satisfies Record<string, [string, number, number, number]>
type Finish = keyof typeof finishes
const names = Object.keys(finishes) as Finish[]

function atlas() {
  const n = names.length, look = new Uint8Array(n * 4), orm = new Uint8Array(n * 4)
  names.forEach((name, i) => {
    const [hex, paint, rough, metal] = finishes[name], c = parseInt(hex.slice(1), 16)
    look.set([c >> 16, (c >> 8) & 255, c & 255, 255], i * 4)
    orm.set([paint * 255, rough * 255, metal * 255, 255], i * 4)
  })
  const [map, roughnessMap] = [look, orm].map((data) => {
    const texture = new DataTexture(data, n, 1)
    texture.magFilter = texture.minFilter = NearestFilter
    texture.needsUpdate = true
    return texture
  })
  map.colorSpace = SRGBColorSpace
  return new MeshStandardMaterial({ map, roughnessMap })
}

/** Parts of one mesh. `lamp` as in render/Vehicles. */
class Parts {
  private readonly list: BufferGeometry[] = []
  put(source: BufferGeometry, finish: Finish, { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1], lamp = 0 }: { at?: P3; turn?: P3; scale?: P3; lamp?: number } = {}) {
    const g = source.index ? source.toNonIndexed() : source, n = g.attributes.position.count, uv = new Float32Array(n * 2), shade = new Float32Array(n * 2)
    g.applyMatrix4(new Matrix4().makeRotationX(turn[0]).premultiply(new Matrix4().makeRotationY(turn[1])).premultiply(new Matrix4().makeRotationZ(turn[2])).scale(new Vector3(...scale)).setPosition(...at))
    for (let i = 0; i < n; i++) {
      uv[i * 2] = (names.indexOf(finish) + 0.5) / names.length
      uv[i * 2 + 1] = 0.5
      shade[i * 2] = Math.min(1, 0.72 + 0.3 * g.attributes.normal.getY(i)) // less light from below
      shade[i * 2 + 1] = lamp / 8
    }
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
    g.setAttribute('uv', new BufferAttribute(uv, 2))
    g.setAttribute('_finish', new BufferAttribute(shade, 2))
    this.list.push(g)
    return this
  }
  box(size: P3, at: P3, finish: Finish, turn?: P3) { return this.put(new BoxGeometry(...size), finish, { at, turn }) }
  rod(points: P3[], r: number, finish: Finish, sides = 7) { return this.put(new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'catmullrom', 0.3), points.length * 5, r, sides), finish) }
  /** An upright plate, outlined by how far back and how high its corners are. */
  fin(points: [z: number, y: number][], thick: number, x: number, finish: Finish) {
    const shape = new Shape()
    points.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)))
    return this.put(new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2).rotateY(-Math.PI / 2), finish, { at: [x, 0, 0] })
  }
  build() { return mergeGeometries(this.list)! }
}

/** The body from nose to tail: how far back, half its width, its top and its belly. */
const hull: [z: number, w: number, top: number, low: number][] = [
  [-2.62, 0.03, 1.13, 1.07], [-2.52, 0.26, 1.32, 0.9], [-2.25, 0.53, 1.56, 0.74], [-1.85, 0.74, 1.8, 0.63], [-1.35, 0.87, 2.01, 0.57], [-0.75, 0.92, 2.14, 0.55], [0, 0.92, 2.18, 0.55], [0.85, 0.87, 2.17, 0.6],
  [1.5, 0.68, 2.1, 0.78], [2.1, 0.44, 2.01, 1.12], [2.8, 0.27, 1.93, 1.4], [4, 0.19, 1.9, 1.55], [5.7, 0.13, 1.9, 1.66], [6.05, 0.05, 1.86, 1.74],
]
function along(z: number) {
  const i = Math.max(1, hull.findIndex((h) => h[0] >= z)), a = hull[i - 1], b = hull[i], before = hull[Math.max(0, i - 2)], after = hull[Math.min(hull.length - 1, i + 1)], t = (z - a[0]) / (b[0] - a[0]), l = b[0] - a[0]
  return [1, 2, 3].map((k) => { // a smooth curve through all of them
    const ma = ((b[k] - before[k]) / (b[0] - before[0])) * l, mb = ((after[k] - a[k]) / (after[0] - a[0])) * l
    return (2 * t ** 3 - 3 * t * t + 1) * a[k] + (t ** 3 - 2 * t * t + t) * ma + (3 * t * t - 2 * t ** 3) * b[k] + (t ** 3 - t * t) * mb
  })
}
const windows: [from: number, to: number][] = [[-0.98, -0.1], [0.06, 0.88]]

/** Skin of the body. Panes come apart from the rest, so that one can see through them. */
function skin(around: number, steps: number) {
  const cuts = [-2.62, -2.52, -2.38, ...windows.flat(), -1.12, 0.98, 6.05], zs = [...new Set([...cuts, ...Array.from({ length: steps + 1 }, (_, i) => -2.62 + 8.67 * (i / steps) ** 1.35)])].sort((a, b) => a - b).filter((z, i, all) => cuts.includes(z) || (z - all[i - 1] > 0.04 && all[i + 1] - z > 0.04))
  const rows = zs.map((z) => {
    const [w, top, low] = along(z), cy = low + (top - low) * 0.46
    return Array.from({ length: around + 1 }, (_, k) => {
      const a = (k / around) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a)
      return new Vector3(w * Math.sign(s) * Math.abs(s) ** 0.78, cy + (c > 0 ? top - cy : cy - low) * Math.sign(c) * Math.abs(c) ** 0.82, z)
    })
  })
  const du = new Vector3(), dv = new Vector3()
  const normals = rows.map((row, i) => row.map((_, k) => {
    dv.subVectors(rows[Math.min(rows.length - 1, i + 1)][k], rows[Math.max(0, i - 1)][k])
    du.subVectors(row[(k + 1) % around], row[(k - 1 + around) % around])
    return new Vector3().crossVectors(dv, du).normalize()
  }))
  const out: Partial<Record<Finish, [number[], number[]]>> = {}
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < around; k++) {
    const z = (zs[i] + zs[i + 1]) / 2, a = Math.abs(((k + 0.5) / around) * 360 - (k + 0.5 > around / 2 ? 360 : 0)) // degrees from the top
    const pane = z > -2.38 && z < -1.12 ? a < 104 : windows.some(([from, to]) => z > from && z < to) && a > 34 && a < 96
    const finish: Finish = pane ? 'glass' : z > 2.7 ? (z > 3.1 && z < 3.4 ? 'stripe' : 'paint') : a > 124 ? 'paint' : a > 112 ? 'stripe' : 'white'
    const [pos, nrm] = (out[finish] ??= [[], []])
    for (const [di, dk] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) { pos.push(...rows[i + di][k + dk].toArray()); nrm.push(...normals[i + di][k + dk].toArray()) }
  }
  return Object.entries(out).map(([finish, [pos, nrm]]) => {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3))
    return [finish as Finish, g] as const
  })
}

const MAST = new Vector3(0, 2.92, 0.25), TAIL = new Vector3(-0.24, 2.12, 5.92)

/** What stands out from the body, the same from near and far. */
function outside(p: Parts, sides: number) {
  for (const s of [-1, 1]) {
    p.rod([[s * 1.08, 0.36, -2.1], [s * 1.08, 0.14, -1.86], [s * 1.08, 0.05, -1.45], [s * 1.08, 0.05, 0], [s * 1.08, 0.05, 1.45]], 0.05, 'trim', sides)
    p.put(new CylinderGeometry(0.075, 0.09, 0.42, sides + 4), 'soot', { at: [s * 0.4, 2.26, 1.42], turn: [Math.PI / 2, s * 0.5, 0] })
    p.box([0.05, 0.15, 0.5], [s * 0.42, 2.25, 0.3], 'soot')
    p.fin([[4.3, 1.66], [4.72, 1.6], [4.86, 2.2], [4.56, 2.24]], 0.035, s * 1.24, 'paint')
    p.put(new SphereGeometry(0.05, 8, 6), s < 0 ? 'port' : 'starboard', { at: [s * 1.28, 1.92, 4.52], lamp: 3 })
  }
  for (const z of [-0.85, 0.8]) p.rod([[-1.08, 0.06, z], [-0.92, 0.34, z], [-0.5, 0.6, z], [0.5, 0.6, z], [0.92, 0.34, z], [1.08, 0.06, z]], 0.04, 'trim', sides)
  p.put(new SphereGeometry(1, sides + 7, sides + 3), 'paint', { at: [0, 2.14, 0.78], scale: [0.44, 0.36, 1.5] })
  p.put(new CylinderGeometry(0.06, 0.08, 0.5, sides + 2), 'metal', { at: [0, 2.68, 0.25] }).put(new CylinderGeometry(0.17, 0.13, 0.08, sides + 4), 'soot', { at: [0, 2.62, 0.25] })
  p.fin([[5.3, 1.86], [5.98, 1.86], [6.62, 3.02], [6.18, 3.02]], 0.08, 0, 'paint').fin([[5.4, 1.72], [5.98, 1.76], [6.22, 1.16], [5.98, 1.12]], 0.06, 0, 'white')
  p.box([2.5, 0.05, 0.4], [0, 1.9, 4.52], 'white').box([0.26, 0.05, 0.05], [-0.12, TAIL.y, TAIL.z], 'metal')
  p.put(new SphereGeometry(0.1, 10, 8), 'lamp', { at: [0, 0.68, -1.92], lamp: 1 }).put(new SphereGeometry(0.05, 8, 6), 'port', { at: [0, 3.05, 6.4], lamp: 4 })
}

export function helicopter(): VehicleModel {
  const body = new Parts(), glass = new Parts(), far = new Parts(), rotor = new Parts(), tail = new Parts()
  for (const [finish, g] of skin(40, 44)) (finish === 'glass' ? glass : body).put(g, finish)
  for (const [finish, g] of skin(14, 13)) far.put(g, finish)
  outside(body, 7)
  outside(far, 4)

  // Inside, behind the glass.
  body.box([1.3, 0.05, 2.4], [0, 0.76, -0.25], 'trim').box([0.9, 0.05, 0.5], [0, 0.78, -1.65], 'trim').box([1.2, 1.1, 0.05], [0, 1.32, 1], 'trim')
  body.box([1.0, 0.3, 0.26], [0, 1.08, -1.72], 'trim', [-0.35, 0, 0]).box([0.24, 0.3, 0.7], [0, 0.86, -1.35], 'trim')
  for (const x of [-0.4, 0.4]) {
    body.box([0.46, 0.13, 0.48], [x, 0.94, -0.74], 'seat').box([0.44, 0.64, 0.1], [x, 1.28, -0.44], 'seat', [0.16, 0, 0]).box([0.4, 0.2, 0.36], [x, 0.8, -0.72], 'trim')
    body.rod([[x, 0.74, -1.22], [x, 1.0, -1.2], [x, 1.2, -1.1]], 0.016, 'trim', 5)
  }
  body.box([1.4, 0.13, 0.46], [0, 0.94, 0.62], 'seat').box([1.4, 0.62, 0.1], [0, 1.28, 0.9], 'seat', [0.12, 0, 0])
  const [, top] = along(-1.7)
  body.rod([[0, along(-2.36)[1] + 0.005, -2.36], [0, top + 0.005, -1.7], [0, along(-1.12)[1] + 0.005, -1.12]], 0.022, 'white', 6)

  // The main rotor turns about its hub, the one at the tail about the line across.
  rotor.put(new CylinderGeometry(0.16, 0.2, 0.16, 12), 'metal')
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, out = (r: number): P3 => [Math.sin(a) * r, 0.03, Math.cos(a) * r]
    rotor.box([0.1, 0.05, 0.7], out(0.45), 'metal', [0, a, 0]).box([0.27, 0.035, 4.1], out(2.75), 'trim', [0, a, 0]).box([0.275, 0.037, 0.22], out(4.7), 'tip', [0, a, 0])
  }
  tail.put(new CylinderGeometry(0.07, 0.07, 0.12, 10), 'metal', { turn: [0, 0, Math.PI / 2] }).box([0.03, 1.5, 0.13], [0, 0, 0], 'trim').box([0.032, 0.16, 0.132], [0, 0.8, 0], 'tip').box([0.032, 0.16, 0.132], [0, -0.8, 0], 'tip')

  const seat = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z)
  return {
    parts: { body: body.build(), glass: glass.build(), far: far.build(), wheel: rotor.build(), steer: tail.build() }, skin: atlas(),
    hubs: [{ at: MAST, front: false }], r: 1, lamp: new Vector3(0, 0.62, -2), pivot: TAIL, axis: new Vector3(1, 0, 0),
    seats: new Map([['driver', seat(0.4, 1.0, -0.72)], ['passenger', seat(-0.4, 1.0, -0.72)]]),
  }
}
/** The blur of the main rotor and of the one at the tail, in metres. */
export const DISCS = { main: 4.82, tail: 0.88 }
