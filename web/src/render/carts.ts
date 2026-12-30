/** Food carts, built in code: kottu on a hot plate, king coconuts under an umbrella and isso vade behind glass. They face -z, with the seller behind them. */
import { CanvasTexture, type Color, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, type Scene } from 'three'
import { Model, modelMaterial, type Finish } from '../world/model'
import { random } from '../world/plants'

export type Fare = 'kottu' | 'thambili' | 'isso'
export const fares: Fare[] = ['kottu', 'thambili', 'isso']
const MOST = 20 // of a kind in sight

const STEEL: Finish = { color: '#b9bfc2', rough: 0.35, metal: 0.7 }, DARK: Finish = { color: '#1d1f22', rough: 0.55, metal: 0.4 }, WOOD: Finish = { color: '#7a5232', rough: 0.8 }, TUBE: Finish = { color: '#fff4dc', rough: 0.3, glow: 1 }

/** A pair of bicycle wheels under a cart. */
function wheels(m: Model, x: number, half: number, r: number) {
  for (const s of [-1, 1]) {
    m.add(m.torus(r, 0.022, 6, 22).rotateX(0), DARK, [x, r, s * half])
    for (let i = 0; i < 4; i++) m.box([0.012, r * 1.95, 0.012], [x, r, s * half], STEEL, [0, 0, (i * Math.PI) / 4])
  }
  m.cylinder(0.018, 0.018, half * 2, [x, r, 0], STEEL, [Math.PI / 2, 0, 0], 6)
}
/** Red and white, or whatever its owner chose, hanging down at the front and the back. */
function awning(m: Model, wide: number, deep: number, y: number) {
  const n = 10, w = wide / n
  for (let i = 0; i < n; i++) {
    const f: Finish = i % 2 ? { color: '#efe9dc', rough: 0.8 } : { color: '#ffffff', rough: 0.8, paint: true }, x = (i + 0.5) * w - wide / 2
    for (const s of [-1, 1]) m.box([w, 0.025, deep / 2 + 0.03], [x, y + 0.12, (s * deep) / 4], f, [s * 0.3, 0, 0]).box([w, 0.15, 0.012], [x, y - 0.03, (s * deep) / 2], f)
  }
}

function kottu() {
  const m = new Model(), PAINT: Finish = { color: '#ffffff', rough: 0.4, paint: true }, R = random(3)
  wheels(m, -0.45, 0.4, 0.3)
  m.box([1.9, 0.5, 0.74], [0, 0.6, 0], PAINT).box([1.94, 0.05, 0.8], [0, 0.88, 0], STEEL).box([1.7, 0.03, 0.012], [0, 0.72, -0.375], { color: '#f0c43a', rough: 0.5 }).box([1.7, 0.03, 0.012], [0, 0.5, -0.375], { color: '#f0c43a', rough: 0.5 })
  m.cylinder(0.03, 0.03, 0.36, [0.8, 0.18, 0], DARK)
  // The hot plate, with what is being chopped on it.
  m.box([0.95, 0.06, 0.64], [-0.36, 0.95, 0.02], DARK)
  for (let i = 0; i < 46; i++) {
    const a = R() * 6.28, r = R() ** 0.7 * 0.24
    m.box([0.07, 0.022, 0.045], [-0.36 + Math.cos(a) * r * 1.25, 0.99 + (0.24 - r) * 0.32, 0.05 + Math.sin(a) * r * 0.8], { color: ['#e8cf93', '#d9b46a', '#f0ddae', '#6f9a3c', '#d9742c'][i % 5], rough: 0.7 }, [R(), R() * 3, R()])
  }
  // Rotis, eggs and bottles in the case at the side.
  for (const x of [0.2, 0.92]) for (const z of [-0.34, 0.3]) m.box([0.025, 0.6, 0.025], [x, 1.2, z], STEEL)
  m.box([0.76, 0.02, 0.68], [0.56, 1.5, -0.02], STEEL).box([0.7, 0.015, 0.6], [0.56, 1.2, -0.02], STEEL)
  for (let i = 0; i < 7; i++) m.cylinder(0.13, 0.13, 0.014, [0.42, 0.92 + i * 0.016, 0], { color: i % 2 ? '#ecd9a6' : '#dcc081', rough: 0.8 }, undefined, 14)
  for (let i = 0; i < 9; i++) m.ball(0.03, [0.66 + (i % 3) * 0.075, 0.94, -0.12 + Math.floor(i / 3) * 0.08], { color: '#d9a878', rough: 0.5 }, [1, 1.25, 1], 8)
  for (const [i, c] of ['#b3201c', '#2f7a35', '#c98a1a', '#7a1f14'].entries()) m.cylinder(0.032, 0.036, 0.19, [0.35 + i * 0.14, 1.3, 0.02], { color: c, rough: 0.25 }, undefined, 9).cylinder(0.014, 0.02, 0.06, [0.35 + i * 0.14, 1.42, 0.02], { color: '#f2efe6', rough: 0.4 }, undefined, 7)
  for (const x of [-0.98, 0.98]) for (const z of [-0.42, 0.42]) m.box([0.035, 1.5, 0.035], [x, 1.58, z], STEEL)
  awning(m, 2.2, 1.35, 2.34)
  m.cylinder(0.018, 0.018, 1.1, [-0.1, 2.2, -0.2], TUBE, [0, 0, Math.PI / 2], 7)
  m.cylinder(0.14, 0.14, 0.42, [-1.16, 0.23, 0.2], { color: '#2458a8', rough: 0.4, metal: 0.3 }, undefined, 12).cylinder(0.06, 0.06, 0.1, [-1.16, 0.48, 0.2], STEEL, undefined, 8)
  return m.build()
}

function thambili() {
  const m = new Model(), R = random(8), NUT = ['#e58a1c', '#dd7a12', '#ee9d2e', '#cf6c10']
  // A plank table with the nuts in a heap, and bunches that still hang together at its feet.
  m.box([1.7, 0.05, 0.85], [0, 0.62, 0], WOOD)
  for (const x of [-0.75, 0.75]) for (const z of [-0.34, 0.34]) m.box([0.06, 0.6, 0.06], [x, 0.3, z], WOOD)
  const nut = (x: number, y: number, z: number) => m.ball(0.105, [x, y, z], { color: NUT[Math.floor(R() * 4)], rough: 0.45 }, [1, 1.18, 1], 9).cylinder(0.02, 0.035, 0.03, [x, y + 0.12, z], { color: '#7d8a3a', rough: 0.8 }, undefined, 6)
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 6 - layer * 2; i++) for (let k = 0; k < 3 - layer; k++) nut(-0.62 + (i + layer) * 0.21 + (R() - 0.5) * 0.03, 0.77 + layer * 0.17, -0.22 + (k + layer * 0.5) * 0.21 + (R() - 0.5) * 0.03)
  for (const [bx, bz] of [[-0.45, -0.62], [0.3, -0.66], [1.05, -0.1]]) for (let i = 0; i < 8; i++) { const a = i * 2.4, r = 0.05 + (i % 4) * 0.055; nut(bx + Math.cos(a) * r * 1.6, 0.13 + (i > 4 ? 0.17 : 0), bz + Math.sin(a) * r) }
  // The knife and what it has cut off.
  m.box([0.34, 0.004, 0.06], [0.55, 0.65, 0.3], STEEL, [0, 0.4, 0]).box([0.13, 0.025, 0.03], [0.76, 0.655, 0.21], WOOD, [0, 0.4, 0])
  for (let i = 0; i < 7; i++) m.ball(0.06, [0.5 + R() * 0.3, 0.655, -0.25 + R() * 0.4], { color: '#f3ead2', rough: 0.7 }, [1, 0.22, 1], 8)
  m.box([0.34, 0.3, 0.26], [-1.05, 0.15, 0.1], { color: '#d8452e', rough: 0.5 })
  // A big umbrella over it all.
  m.cylinder(0.025, 0.025, 2.4, [0, 1.2, 0.46], STEEL, undefined, 8)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, b = a + Math.PI / 4, rim = (t: number, r: number, y: number): [number, number, number] => [Math.cos(t) * r, y, 0.36 + Math.sin(t) * r], f: Finish = i % 2 ? { color: '#f2ead8', rough: 0.75 } : { color: '#ffffff', rough: 0.75, paint: true }
    for (const flip of [false, true]) {
      const inner = [rim(a, 0.04, 2.5), rim(a, 0.65, 2.36), rim(a, 1.25, 2.02)], outer = [rim(b, 0.04, 2.5), rim(b, 0.65, 2.36), rim(b, 1.25, 2.02)]
      m.loft(inner.map((p, k) => (flip ? [p, outer[k]] : [outer[k], p])), f, { closed: false, caps: false })
    }
  }
  return m.build()
}

function isso() {
  const m = new Model(), PAINT: Finish = { color: '#ffffff', rough: 0.4, paint: true }, R = random(5)
  wheels(m, 0, 0.42, 0.34)
  m.box([1.35, 0.36, 0.72], [0, 0.74, 0], PAINT).box([1.4, 0.04, 0.78], [0, 0.94, 0], STEEL).box([1.2, 0.05, 0.012], [0, 0.78, -0.367], { color: '#ffffff', rough: 0.5 })
  m.cylinder(0.025, 0.025, 0.56, [0.6, 0.28, 0], DARK).tube([[-0.66, 0.86, -0.28], [-1.0, 0.98, -0.28], [-1.0, 0.98, 0.28], [-0.66, 0.86, 0.28]], 0.018, STEEL, 6, 14)
  for (const x of [-0.64, 0.64]) for (const z of [-0.33, 0.33]) m.box([0.025, 0.62, 0.025], [x, 1.26, z], STEEL)
  m.box([1.28, 0.012, 0.62], [0, 1.22, 0], STEEL).box([1.42, 0.05, 0.82], [0, 1.6, 0], PAINT)
  // Vade with a prawn on top, in rows, and a bowl of onion sambol.
  for (const y of [0.975, 1.24]) for (let i = 0; i < 7; i++) for (let k = 0; k < 3; k++) {
    const x = -0.5 + i * 0.165 + (R() - 0.5) * 0.02, z = -0.2 + k * 0.17
    m.ball(0.066, [x, y, z], { color: ['#a8622a', '#b9702f', '#96541f'][(i + k) % 3], rough: 0.7 }, [1, 0.32, 1], 9).add(m.torus(0.022, 0.009, 5, 8).rotateX(Math.PI / 2), { color: '#f0703a', rough: 0.5 }, [x, y + 0.024, z])
  }
  m.cylinder(0.11, 0.07, 0.07, [0.5, 1.0, 0.24], STEEL, undefined, 12).cylinder(0.1, 0.1, 0.01, [0.5, 1.032, 0.24], { color: '#c8456a', rough: 0.7 }, undefined, 12)
  m.cylinder(0.016, 0.016, 0.8, [0, 1.565, -0.1], TUBE, [0, 0, Math.PI / 2], 7)
  return m.build()
}

const words: Record<Fare, [si: string, en: string, ground: string, ink: string]> = { kottu: ['කොත්තු රොටී', 'KOTTU ROTI', '#b3201c', '#ffe27a'], thambili: ['තැඹිලි', 'KING COCONUT', '#f4e7c4', '#b4520c'], isso: ['ඉස්සෝ වඩේ', 'ISSO VADE', '#12507e', '#ffffff'] }
const WIDE = 512, HIGH = 128
/** Three painted boards on one picture. Only drawn once the letters are there. */
function boards() {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!
  canvas.width = WIDE
  canvas.height = HIGH * 3
  const map = new CanvasTexture(canvas), draw = () => {
    fares.forEach((fare, i) => {
      const [si, en, ground, ink] = words[fare], y = i * HIGH
      c.fillStyle = ground
      c.fillRect(0, y, WIDE, HIGH)
      c.strokeStyle = c.fillStyle = ink
      c.lineWidth = 5
      c.strokeRect(8, y + 8, WIDE - 16, HIGH - 16)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = '700 56px "Noto Sans Sinhala Variable", sans-serif'
      c.fillText(si, WIDE / 2, y + 48)
      c.font = '700 28px "Archivo Variable", sans-serif'
      c.fillText(en, WIDE / 2, y + 99)
    })
    map.needsUpdate = true
  }
  draw()
  void document.fonts?.load('700 56px "Noto Sans Sinhala Variable"', words.kottu[0]).then(draw)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  const material = new MeshStandardMaterial({ map, roughness: 0.5 })
  material.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (0.05 + 0.75 * LAMPS);') }
  material.customProgramCacheKey = () => 'boards'
  return material
}
/** Where the board hangs: how wide it is, how high, and how far to the front. */
const hangs: Record<Fare, [wide: number, y: number, z: number]> = { kottu: [1.5, 2.62, -0.5], thambili: [0.92, 0.4, -0.95], isso: [1.2, 1.79, -0.36] }

export class Carts {
  private readonly bodies: Record<Fare, InstancedMesh>
  private readonly signs: Record<Fare, InstancedMesh>
  constructor(scene: Scene) {
    const material = modelMaterial(), painted = boards(), make = { kottu, thambili, isso }
    const mesh = (fare: Fare, sign: boolean): InstancedMesh => {
      const [wide, y, z] = hangs[fare], high = (wide * HIGH) / WIDE
      let geometry
      if (sign) {
        geometry = new PlaneGeometry(wide, high).rotateY(Math.PI).rotateX(fare === 'thambili' ? 0.2 : 0).translate(0, y, z)
        const { uv } = geometry.attributes, row = fares.indexOf(fare)
        for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / 3)
      } else geometry = make[fare]()
      const out: InstancedMesh = new InstancedMesh(geometry, sign ? painted : material, MOST)
      out.frustumCulled = false
      out.castShadow = !sign
      out.receiveShadow = true
      out.count = 0
      scene.add(out)
      return out
    }
    this.bodies = Object.fromEntries(fares.map((f) => [f, mesh(f, false)])) as Record<Fare, InstancedMesh>
    this.signs = Object.fromEntries(fares.map((f) => [f, mesh(f, true)])) as Record<Fare, InstancedMesh>
  }
  /** Put up the carts nearby. */
  show(list: { x: number; y: number; z: number; heading: number; fare: Fare; color: Color }[]) {
    for (const f of fares) this.bodies[f].count = this.signs[f].count = 0
    for (const { x, y, z, heading, fare, color } of list) {
      const body = this.bodies[fare], sign = this.signs[fare]
      if (body.count === MOST) continue
      matrix.makeRotationY(-heading).setPosition(x, y, z)
      body.setColorAt(body.count, color)
      body.setMatrixAt(body.count++, matrix)
      sign.setMatrixAt(sign.count++, matrix)
    }
    for (const mesh of [...Object.values(this.bodies), ...Object.values(this.signs)]) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}
const matrix = new Matrix4()
