/** Street dogs and crows, built in code: a few parts each, put together and moved for every animal. */
import { DynamicDrawUsage, Euler, InstancedMesh, Matrix4, Quaternion, Vector3, Color, type BufferGeometry, type Scene } from 'three'
import { contactShade, Model, modelMaterial, type Finish } from '../world/model'
import { MIRRORED } from '../world/water'

type P3 = [number, number, number]
/** What a dog does with its body: it walks on `stride`, `sits`, `lies` with its head on its paws, sniffs with its `nose` down, barks and wags. */
export interface DogPose { x: number; y: number; z: number; heading: number; color: Color; size: number; stride: number; speed: number; sits: number; lies: number; nose: number; bark: number; wag: number; look: number }
/** `flap` is the angle of the wings, or null while they are folded. */
export interface CrowPose { x: number; y: number; z: number; heading: number; pitch: number; roll: number; flap: number | null; peck: number }

const FUR: Finish = { color: '#ffffff', rough: 0.95, paint: true }, SOOT: Finish = { color: '#5a4c44', rough: 0.9, paint: true }, PALE: Finish = { color: '#ffffff', rough: 0.95 }, NOSE: Finish = { color: '#121011', rough: 0.35 }
/** Ellipses along a line: middle, half the width and half the height of each. They run from the tail to the nose. */
const hull = (m: Model, rings: [z: number, y: number, w: number, h: number][], f: Finish, sides = 12) =>
  m.loft(rings.map(([z, y, w, h]) => Array.from({ length: sides }, (_, i): P3 => { const a = (i / sides) * Math.PI * 2; return [-Math.cos(a) * w, y + Math.sin(a) * h, z] })), f)

const SHOULDER: P3 = [0.072, 0.42, -0.19], HIP: P3 = [0.066, 0.44, 0.21], NECK: P3 = [0, 0.49, -0.24], SKULL: P3 = [0, 0.115, -0.1], TAIL: P3 = [0, 0.52, 0.3]
const UPPER = 0.2, LOWER = 0.22
/** Half a metre at the shoulder, lean, with a deep chest and a belly that is drawn up. */
function dog() {
  const torso = hull(new Model(), [[0.33, 0.49, 0.02, 0.03], [0.3, 0.475, 0.06, 0.07], [0.21, 0.468, 0.084, 0.092], [0.1, 0.478, 0.076, 0.078], [-0.03, 0.455, 0.087, 0.108], [-0.16, 0.432, 0.096, 0.136], [-0.24, 0.44, 0.085, 0.13], [-0.3, 0.46, 0.055, 0.09], [-0.33, 0.47, 0.02, 0.04]], FUR)
  const neck = hull(new Model(), [[0.12, -0.05, 0.03, 0.04], [0.05, -0.025, 0.066, 0.082], [-0.03, 0.035, 0.064, 0.078], [-0.09, 0.095, 0.058, 0.064], [-0.12, 0.12, 0.03, 0.035]], FUR)
  const head = hull(new Model(), [[0.06, 0, 0.025, 0.03], [0.035, 0.006, 0.052, 0.052], [-0.015, 0.016, 0.066, 0.062], [-0.065, 0.01, 0.058, 0.05], [-0.1, -0.008, 0.038, 0.036], [-0.125, -0.013, 0.033, 0.031]], FUR)
  hull(head, [[-0.105, -0.011, 0.038, 0.035], [-0.15, -0.016, 0.031, 0.029], [-0.185, -0.015, 0.025, 0.024], [-0.2, -0.012, 0.012, 0.014]], SOOT, 10)
  head.ball(0.013, [0, 0, -0.2], NOSE, [1.2, 0.9, 0.8], 8)
  for (const s of [-1, 1]) {
    head.ball(0.0105, [s * 0.036, 0.034, -0.078], NOSE, undefined, 7)
    // Ears that stand up and tip over at the end.
    head.loft([[[s * 0.016, 0.066, -0.02], [s * 0.066, 0.036, -0.02], [s * 0.044, 0.046, 0.012]], [[s * 0.036, 0.112, -0.022], [s * 0.074, 0.088, -0.022], [s * 0.058, 0.094, 0]], [[s * 0.066, 0.116, -0.062], [s * 0.073, 0.11, -0.062], [s * 0.07, 0.113, -0.058]]].map((ring) => (s > 0 ? ring : [...ring].reverse())) as P3[][], SOOT)
  }
  const tail = new Model().tube([[0, -0.02, -0.02], [0, 0.06, 0.07], [0, 0.15, 0.11], [0, 0.23, 0.07], [0, 0.25, 0]], 0.02, FUR, 7, 14)
  const upper = new Model().cylinder(0.05, 0.029, UPPER, [0, -UPPER / 2, 0], FUR, undefined, 10).ball(0.05, [-0, -0.005, 0], FUR, [0.62, 1.3, 1.1], 12)
  const thigh = hull(new Model(), [[-0.075, -0.03, 0.012, 0.03], [-0.05, -0.035, 0.034, 0.075], [0, -0.04, 0.042, 0.1], [0.045, -0.035, 0.032, 0.075], [0.07, -0.03, 0.01, 0.03]], FUR).cylinder(0.046, 0.028, UPPER * 0.75, [0, -UPPER * 0.62, 0], FUR, undefined, 12)
  const lower = new Model().ball(0.029, [0, 0, 0], FUR, undefined, 8).cylinder(0.027, 0.017, LOWER, [0, -LOWER / 2, 0], FUR, undefined, 8).ball(0.027, [0, -LOWER + 0.004, -0.014], PALE, [0.95, 0.65, 1.4], 8)
  return { torso: torso.build(), neck: neck.build(), head: head.build(), tail: tail.build(), upper: upper.build(), thigh: thigh.build(), lower: lower.build() }
}

/** A house crow: black, with a grey neck. */
function crow() {
  const BLACK: Finish = { color: '#0c0d11', rough: 0.42 }, ASH: Finish = { color: '#5d5b5c', rough: 0.8 }
  const body = hull(new Model(), [[0.2, 0.15, 0.03, 0.006], [0.1, 0.155, 0.04, 0.018], [0.05, 0.16, 0.05, 0.045], [-0.03, 0.17, 0.055, 0.058]], BLACK, 9)
  hull(body, [[-0.03, 0.17, 0.055, 0.058], [-0.08, 0.195, 0.045, 0.05], [-0.115, 0.22, 0.034, 0.036]], ASH, 9)
  body.ball(0.034, [0, 0.235, -0.135], BLACK, [0.9, 0.95, 1.15], 9)
  hull(body, [[-0.16, 0.232, 0.014, 0.016], [-0.2, 0.228, 0.009, 0.012], [-0.225, 0.22, 0.002, 0.003]], BLACK, 6)
  for (const s of [-1, 1]) body.cylinder(0.004, 0.004, 0.12, [s * 0.022, 0.06, 0], BLACK, undefined, 4).box([0.018, 0.004, 0.05], [s * 0.022, 0.003, -0.012], BLACK)
  // Folded wings lie along the back; spread ones are drawn apart.
  const folded = new Model(), wing = new Model()
  for (const s of [-1, 1]) folded.ball(0.05, [s * 0.043, 0.175, 0.05], BLACK, [0.35, 0.8, 2.7], 9)
  const edge: P3[][] = [[[0, 0, -0.06], [0, 0.012, 0], [0, 0, 0.09]], [[0.14, 0.02, -0.075], [0.14, 0.03, 0], [0.14, 0.018, 0.1]], [[0.28, 0.015, -0.05], [0.28, 0.02, 0.01], [0.28, 0.01, 0.1]], [[0.4, 0, 0.01], [0.4, 0.003, 0.04], [0.4, 0, 0.085]]]
  wing.loft(edge, BLACK, { closed: false, caps: false }).loft(edge.map((r) => [...r].reverse()), BLACK, { closed: false, caps: false })
  for (let i = 0; i < 4; i++) wing.box([0.13, 0.003, 0.02], [0.41 - i * 0.012, 0, 0.022 + i * 0.022], BLACK, [0, -0.12 - i * 0.14, 0])
  return { body: body.build(), folded: folded.build(), wing: wing.build() }
}

const at = new Vector3(), size = new Vector3(), turn = new Quaternion(), euler = new Euler(), frame = new Matrix4(), part = new Matrix4(), joint = new Matrix4(), knee = new Matrix4(), trunk = new Matrix4()
const pose = (out: Matrix4, [x, y, z]: P3, rx = 0, ry = 0, rz = 0, sx = 1) => out.compose(at.set(x, y, z), turn.setFromEuler(euler.set(rx, ry, rz, 'YXZ')), size.set(sx, 1, 1))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export class Animals {
  private readonly dogs: Record<keyof ReturnType<typeof dog>, InstancedMesh>
  private readonly crows: Record<keyof ReturnType<typeof crow>, InstancedMesh>
  private readonly shade: InstancedMesh
  constructor(scene: Scene, kennel: number, flock: number) {
    const fur = modelMaterial(), feathers = modelMaterial({ value: 0 }, true)
    const put = <K extends string>(parts: Record<K, BufferGeometry>, material: typeof fur, many: (name: K) => number) => Object.fromEntries(Object.entries<BufferGeometry>(parts).map(([name, geometry]) => {
      const mesh: InstancedMesh = new InstancedMesh(geometry, material, many(name as K))
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.layers.enable(MIRRORED)
      scene.add(mesh)
      return [name, mesh]
    })) as Record<K, InstancedMesh>
    this.dogs = put(dog(), fur, (name) => (name === 'lower' ? kennel * 4 : name === 'upper' || name === 'thigh' ? kennel * 2 : kennel))
    this.crows = put(crow(), feathers, (name) => (name === 'wing' ? flock * 2 : flock))
    for (const mesh of Object.values(this.dogs)) mesh.setColorAt(0, new Color())
    const patch = contactShade()
    scene.add(this.shade = new InstancedMesh(patch.geometry, patch.material, kennel))
    for (const mesh of this.meshes) mesh.frustumCulled = false
  }
  private get meshes() { return [...Object.values(this.dogs), ...Object.values(this.crows), this.shade] }
  begin() { for (const mesh of this.meshes) mesh.count = 0 }

  dog({ x, y, z, heading, color, size: big, stride, speed, sits, lies, nose, bark, wag, look }: DogPose) {
    const { dogs, shade } = this, add = (mesh: InstancedMesh, m: Matrix4) => { mesh.setColorAt(mesh.count, color); mesh.setMatrixAt(mesh.count++, m) }
    const runs = Math.min(1, Math.max(0, (speed - 2.4) / 3)), moves = Math.min(1, speed / 0.6), swing = mix(0.42, 0.75, runs) * moves
    const bounce = Math.abs(Math.sin(stride)) * mix(0.012, 0.05, runs) * moves
    // Lying down its belly is on the ground; sitting its back end goes down and its chest up.
    pose(frame, [x, y + bounce, z], 0, -heading).scale(size.setScalar(big))
    trunk.copy(frame).multiply(pose(part, [0, -0.17 * sits - 0.3 * lies, 0.05 * sits], sits * 0.72 + lies * 0.05 + Math.sin(stride * 2) * 0.09 * runs, 0, lies * 0.12))
    add(dogs.torso, trunk)
    joint.copy(trunk).multiply(pose(part, [NECK[0], NECK[1] - nose * 0.13, NECK[2]], -sits * 0.35 - nose * 1.45 - runs * 0.4 - lies * 1.15 + bark * 0.2, look * 0.5 * (1 - lies), 0))
    add(dogs.neck, joint)
    add(dogs.head, joint.multiply(pose(part, SKULL, -sits * 0.32 + nose * 0.35 + runs * 0.3 + lies * 1.0 + bark * 0.25, look * 0.6 * (1 - lies), 0)))
    add(dogs.tail, part.copy(trunk).multiply(pose(knee, TAIL, lies * 1.5 + sits * 0.9 - runs * 0.5, Math.sin(wag) * 0.55 * (1 - lies), 0)))
    for (const [front, side] of [[1, 1], [1, -1], [0, 1], [0, -1]]) {
      // Opposite legs go together in a trot; in a gallop front and back take turns.
      const phase = stride + mix((front ^ (side > 0 ? 1 : 0)) * Math.PI, front * Math.PI * 0.9 + side * 0.35, runs), reach = Math.sin(phase) * swing, lift = Math.max(0, Math.cos(phase)) * mix(0.75, 1.25, runs) * moves
      const [px, py, pz] = front ? SHOULDER : HIP
      let hip = reach, bend = front ? lift : -lift
      if (!front) { hip += 0.24 - 0.02; bend -= 0.42 } else { hip -= 0.08; bend += 0.1 } // hocks point back
      if (sits) { hip = mix(hip, front ? -0.62 : 0.95, sits); bend = mix(bend, front ? -0.05 : -2.0, sits) }
      if (lies) { hip = mix(hip, front ? 1.22 : 1.25, lies); bend = mix(bend, front ? 0.28 : -2.75, lies) }
      joint.copy(trunk).multiply(pose(part, [px * side * (1 + lies * 0.35), py, pz], hip, 0, side * lies * 0.12))
      add(front ? dogs.upper : dogs.thigh, joint)
      add(dogs.lower, joint.multiply(pose(part, [0, -UPPER, 0], bend)))
    }
    shade.setMatrixAt(shade.count++, pose(part, [x, y + 0.02, z], 0, -heading).scale(size.set((0.16 + lies * 0.05) * big, 1, 0.42 * big)))
  }

  crow({ x, y, z, heading, pitch, roll, flap, peck }: CrowPose) {
    const { crows } = this
    pose(frame, [x, y, z], pitch, -heading, roll)
    if (peck) frame.multiply(pose(part, [0, 0.03 * peck, 0], -0.95 * peck))
    crows.body.setMatrixAt(crows.body.count++, frame)
    if (flap === null) return void crows.folded.setMatrixAt(crows.folded.count++, frame)
    for (const side of [1, -1]) crows.wing.setMatrixAt(crows.wing.count++, part.copy(frame).multiply(pose(joint, [side * 0.035, 0.2, -0.01], 0, 0, flap * side, side)))
  }

  finish() {
    for (const mesh of this.meshes) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}
