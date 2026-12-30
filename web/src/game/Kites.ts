/** Kites over Galle Face Green, as on any windy afternoon, and the people at the other end of the string. They come down for the rain and the night. */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type Scene } from 'three'
import type { Fields } from '../world/surfaces'
import type { Folk, Person } from './Folk'
import { along, distance, type Point } from './Roads'

const SPOTS: [x: number, z: number][] = [[-8, 332], [6, 372], [-4, 418], [16, 452], [6, 498], [24, 532], [30, 578], [42, 618]]
const WIND = 1.05 // where it blows to: inland, from the sea
const BITS = 14 // pieces of a string
const CLOTH = ['#d8262c', '#f0b41e', '#1f7fc4', '#e8641c', '#2f9a4a', '#d63a8a', '#7a3fb0', '#f4f1e6']

/** A diamond with a cross in another colour and a long tail. It flies with its face to -z and its nose up. */
function kite() {
  const pos: number[] = [], shade: number[] = [], sway: number[] = []
  const tri = (a: number[], b: number[], c: number[], tone: number, s = [0, 0, 0]) => { pos.push(...a, ...b, ...c); for (const k of s) { shade.push(tone, tone, tone); sway.push(k) } }
  const top = [0, 0.75, 0], left = [-0.62, 0.15, 0.1], right = [0.62, 0.15, 0.1], low = [0, -0.85, 0], mid = [0, 0.15, -0.04]
  tri(top, left, mid, 1); tri(top, mid, right, 0.45); tri(left, low, mid, 0.45); tri(right, mid, low, 1)
  for (let i = 0; i < 16; i++) { // ribbons, narrower towards the end
    const y = -0.85 - i * 0.24, w = 0.07 * (1 - i / 20), n = y - 0.24
    tri([-w, y, 0], [w, y, 0], [-w, n, 0], i % 2 ? 1 : 0.45, [i, i, i + 1]); tri([w, y, 0], [w, n, 0], [-w, n, 0], i % 2 ? 1 : 0.45, [i, i + 1, i + 1])
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(shade), 3))
  g.setAttribute('sway', new BufferAttribute(new Float32Array(sway), 1))
  g.computeVertexNormals()
  return g
}

const at = new Vector3(), turn = new Quaternion(), tilt = new Quaternion(), size = new Vector3(), matrix = new Matrix4(), UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0), AHEAD = new Vector3(0, 0, 1)

interface Flyer extends Point { who: Person | null; out: number; line: number; seed: number }

export class Kites {
  private readonly flyers: Flyer[] = SPOTS.map(([x, z], i) => ({ x, z, who: null, out: 1, line: 34 + ((i * 17) % 30), seed: i * 2.7 }))
  private readonly mesh: InstancedMesh
  private readonly strings: LineSegments<BufferGeometry, LineBasicMaterial>
  private readonly time = { value: 0 }
  constructor(scene: Scene, private readonly folk: Folk, private readonly fields: Fields) {
    const cloth = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.7 })
    cloth.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.time
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway;\nuniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat along = sway * 0.42, late = uTime * 6.5 - along + instanceMatrix[3].x;\ntransformed.x += sin(late) * 0.035 * sway; transformed.z += (cos(late * 0.8) * 0.03 + 0.05) * sway;')
        // The light shines through the cloth.
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.22 * (1.0 - night);')
    }
    cloth.customProgramCacheKey = () => 'kite'
    this.mesh = new InstancedMesh(kite(), cloth, SPOTS.length)
    SPOTS.forEach((_, i) => this.mesh.setColorAt(i, new Color(CLOTH[i % CLOTH.length])))
    this.mesh.castShadow = true
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(SPOTS.length * BITS * 6), 3).setUsage(DynamicDrawUsage))
    this.strings = new LineSegments(g, new LineBasicMaterial({ color: '#e9e6dc', transparent: true, opacity: 0.4 }))
    for (const o of [this.mesh, this.strings]) { o.frustumCulled = false; scene.add(o) }
  }
  clear() { for (const f of this.flyers) f.who = null }
  /** How many are up, for tests. */
  get up() { return this.flyers.filter((f) => f.out > 0.5).length }

  private weather(rain: number, night: number) { return rain < 0.08 && night < 0.55 }
  tend(player: Point, seen: (p: Point) => boolean, fresh: boolean, rain: number, night: number) {
    const { folk } = this, flies = this.weather(rain, night)
    if (fresh) for (const f of this.flyers) f.out = flies ? 1 : 0
    for (const f of this.flyers) {
      if (f.who && !folk.others.includes(f.who)) f.who = null
      const far = distance(f, player), wanted = far < 170 && flies
      if (f.who && !wanted && f.out < 0.05 + (far > 190 ? 1 : 0) && (far > 190 || !seen(f.who))) { folk.remove(f.who); f.who = null }
      if (f.who || !wanted || (!fresh && seen(f)) || !folk.valid(f, 0.4)) continue
      const heading = WIND + Math.sin(f.seed) * 0.3
      f.who = folk.add({ x: f.x, z: f.z, heading }, 'street', 'post', 31000 + Math.round(f.seed * 100))
      f.who.post = { x: f.x, z: f.z, heading }
    }
  }

  update(dt: number, seconds: number, player: Point, rain: number, storm: number, night: number) {
    this.time.value = seconds
    const flies = this.weather(rain, night), line = this.strings.geometry.attributes.position, spots = line.array as Float32Array
    const near = distance(player, { x: 15, z: 460 }) < 1500
    this.mesh.visible = this.strings.visible = near && this.flyers.some((f) => f.out > 0.03)
    if (!near) return
    let n = 0
    this.flyers.forEach((f, i) => {
      const holds = !f.who || f.who.mood === 'post' || f.who.mood === 'chat'
      f.out += Math.max(-dt * 0.16, Math.min(dt * 0.11, (flies && holds ? 1 : 0) - f.out))
      if (f.who?.post) f.who.post.act = f.out > 0.03 ? { string: (seconds * 0.45 + f.seed) % 1 } : undefined
      const t = seconds * (0.5 + storm * 0.5) + f.seed, long = f.line * f.out, h = WIND + Math.sin(t * 0.31) * 0.2 + Math.sin(t * 0.83) * 0.08, rise = (0.82 + Math.sin(t * 0.47) * 0.1 + Math.sin(t * 1.3) * 0.05) * Math.min(1, f.out * 3)
      const from = f.who && holds ? along(f.who, f.who.heading, 0.42, 0.1) : f, ground = this.fields.rise(f.x, f.z) + this.fields.height(f.x, f.z) + 1.35
      const to = along(from, h, Math.cos(rise) * long), y = ground + Math.sin(rise) * long
      turn.setFromAxisAngle(UP, -h + Math.PI).multiply(tilt.setFromAxisAngle(SIDE, 0.62)).multiply(tilt.setFromAxisAngle(AHEAD, Math.sin(t * 1.1) * 0.3 + Math.sin(t * 2.3) * 0.12))
      this.mesh.setMatrixAt(i, matrix.compose(at.set(to.x, y, to.z), turn, size.setScalar(f.out > 0.03 ? 1.7 : 0)))
      for (let k = 0; k < BITS; k++) for (const u of [k / BITS, (k + 1) / BITS]) { // it sags a little
        const sag = Math.sin(u * Math.PI) * long * 0.05
        spots[n++] = from.x + (to.x - from.x) * u
        spots[n++] = ground + (y - ground) * u - sag
        spots[n++] = from.z + (to.z - from.z) * u
      }
    })
    this.mesh.instanceMatrix.needsUpdate = line.needsUpdate = true
  }
}
