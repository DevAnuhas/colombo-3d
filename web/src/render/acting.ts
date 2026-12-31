/** What people do with their bodies on top of standing and walking: aim, punch, duck, put their hands up and fall over. */
import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, Matrix4, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Skeleton } from './Skeleton'

export interface Act {
  /** How far over they have fallen, 1 is flat on the ground, and whether on their back. */
  fall?: number
  back?: boolean
  /** Pointing a pistol: up or down, and how far to the right of where the feet point. */
  aim?: { pitch: number; twist: number; /** 1 right after a shot. */ kick: number }
  gun?: boolean
  bag?: boolean
  /** Swinging a fist, from 0 to 1. Negative with the left. */
  punch?: number
  guard?: boolean
  hands?: 'up' | 'head' | 'wave'
  phone?: boolean
  /** Speaking, with the hands as well. */
  talk?: boolean
  umbrella?: boolean
  /** Chopping kottu with a blade in each hand, or paying out the string of a kite: how far through the round, from 0 to 1. */
  chop?: number
  string?: number
  /** Something to eat or drink in the right hand, and how close to the mouth it is. */
  snack?: { what: keyof typeof snacks; bite: number }
  /** Sitting on the heels. */
  duck?: number
  dance?: Moves
  /** Something that glows in the right hand: which of its colours. */
  stick?: number
}
/** Dancing: beats so far, which of the `STYLES` moves, and how far the arms are up, from 0 to 1. The last one is a DJ at the decks. */
export interface Moves { beat: number; style: number; up: number }
export const STYLES = 6

/** What stalls sell, as a stretched ball: its size, its colour, and what it costs and does. */
export const snacks = {
  thambili: { size: [0.085, 0.1, 0.085], color: '#e07a12' },
  isso: { size: [0.06, 0.02, 0.06], color: '#a8622a' },
  kottu: { size: [0.1, 0.035, 0.08], color: '#efe6d2' },
} satisfies Record<string, { size: [number, number, number]; color: string }>

const to = new Vector3(), pole = new Vector3(), dir = new Vector3(), palm = new Vector3(), side = new Vector3(), hip = new Vector3(), feet = [new Vector3(), new Vector3()]
const tilt = new Matrix4()
const ease = (t: number) => t * t * (3 - 2 * t)

/** Three boxes: the slide, the grip and the guard. The barrel points along +x and the sights along -z, as a hand holds it with the arms out. */
export function pistol() {
  const parts = [new BoxGeometry(0.2, 0.027, 0.036).translate(0.075, 0, -0.045), new BoxGeometry(0.044, 0.026, 0.115).rotateY(-0.2).translate(0, 0, 0.025), new BoxGeometry(0.055, 0.01, 0.03).translate(0.05, 0, -0.012)]
  const position: number[] = [], normal: number[] = [], index: number[] = []
  for (const part of parts) {
    const base = position.length / 3
    position.push(...part.attributes.position.array)
    normal.push(...part.attributes.normal.array)
    index.push(...Array.from(part.index!.array, (i) => i + base))
  }
  const all = new BufferGeometry()
  all.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  all.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  return all.setIndex(index)
}

/** A blade for chopping kottu, held at the origin with its edge down. */
export const chopper = () => mergeGeometries([new BoxGeometry(0.17, 0.11, 0.006).translate(0.12, -0.05, 0), new BoxGeometry(0.09, 0.03, 0.024)])

/** Eight panels on a stick, which a hand holds at the origin. White takes the owner's colour, the stick stays dark. */
export function umbrella() {
  const paint = (part: BufferGeometry, tone: number) => part.setAttribute('color', new BufferAttribute(new Float32Array(part.attributes.position.count * 3).fill(tone), 3))
  const roof = new ConeGeometry(0.56, 0.2, 8, 3, true), at = roof.attributes.position
  for (let i = 0; i < at.count; i++) at.setY(i, 0.1 - (Math.hypot(at.getX(i), at.getZ(i)) / 0.56) ** 1.9 * 0.23) // bulges
  roof.computeVertexNormals()
  return mergeGeometries([paint(roof.translate(0, 0.78, 0), 1), paint(new CylinderGeometry(0.008, 0.008, 0.94, 5).translate(0, 0.42, 0), 0.05), paint(new CylinderGeometry(0.016, 0.016, 0.13, 6), 0.03)])
}

const shoulder = (body: Skeleton, s: 'l' | 'r') => body.at[body.index[`upperarm_${s}`]]

/** Bounce on the beat, step from side to side, and use the arms or not, each in their own way. */
function groove(body: Skeleton, { beat, style, up }: Moves) {
  const sway = Math.sin(beat * Math.PI), dip = 0.5 + 0.5 * Math.cos(beat * Math.PI * 2), plays = style === 5, steps = style === 1 || style === 4 // lowest on the beat
  for (const [i, s] of (['l', 'r'] as const).entries()) feet[i].copy(body.at[body.index[`foot_${s}`]])
  body.settle(hip.copy(body.at[0]).add(to.set(sway * (steps ? 0.075 : 0.035), -0.03 - (plays ? 0.02 : 0.05) * dip, 0)))
  for (const [i, s] of (['l', 'r'] as const).entries()) {
    if (steps) feet[i].y += Math.max(0, s === 'r' ? -sway : sway) * 0.085
    body.reach('leg', s, feet[i], pole.set(s === 'r' ? 0.35 : -0.35, 0.2, -1))
  }
  body.bow(plays ? 0.2 + 0.06 * dip : 0.05 + 0.12 * dip, sway * (style === 3 ? 0.08 : 0.24))
  for (const s of ['l', 'r'] as const) {
    const sign = s === 'r' ? 1 : -1, from = shoulder(body, s), swing = Math.sin(beat * Math.PI + (s === 'r' ? 0 : Math.PI))
    const high = ease(Math.min(1, Math.max(0, plays ? (s === 'r' ? up * 2.4 - 1.5 : 0) : style === 2 ? (s === 'r' ? up * 1.6 : 0) : style === 3 ? 0 : up * 1.4 - 0.2)))
    if (plays) to.set(from.x * 0.8 + sign * 0.06 * Math.sin(beat * 0.39 + sign), from.y - 0.36, from.z - 0.4)
    else to.set(from.x + sign * 0.07, from.y - 0.25 + 0.075 * swing, from.z - 0.27 - 0.05 * swing)
    to.lerp(hip.set(from.x + sign * (0.14 + 0.05 * sway), from.y + 0.36 + 0.1 * (1 - dip), from.z - 0.13), high)
    body.reach('arm', s, to, pole.set(sign, -0.8 + 0.5 * high, 0.3 - 0.6 * high))
    dir.set(-sign * 0.3 * (1 - high), (plays ? -0.25 : 0.35) + 1.2 * high, -1 + high).normalize()
    palm.set(-sign, 0, 0).addScaledVector(dir, sign * dir.x).normalize()
    body.grasp(s, dir, palm)
  }
}

/** Bend a settled body into the act, and move `place`, where it stands, along with it. */
export function act(body: Skeleton, { fall = 0, back = false, aim, punch, guard, hands, umbrella: covered, chop, string, snack, duck = 0, dance }: Act, place: Matrix4) {
  if (dance) groove(body, dance)
  if (duck > 0) {
    // Keep the feet where they are and lower the hips.
    const ankles = (['l', 'r'] as const).map((s, i) => feet[i].copy(body.at[body.index[`foot_${s}`]]))
    body.settle(hip.copy(body.at[0]).add(to.set(0, -0.42 * duck, 0.14 * duck)))
    for (const [i, s] of (['l', 'r'] as const).entries()) body.reach('leg', s, ankles[i], pole.set(s === 'r' ? 0.35 : -0.35, 0.2, -1))
    body.bow(0.75 * duck)
  }
  if (aim) {
    const { pitch, twist, kick } = aim
    if (Math.abs(twist) > 0.01) body.bow(0, twist * 0.8)
    dir.set(Math.sin(twist) * Math.cos(pitch), Math.sin(pitch), -Math.cos(twist) * Math.cos(pitch))
    side.set(Math.cos(twist), 0, Math.sin(twist))
    const r = shoulder(body, 'r')
    to.copy(r).addScaledVector(dir, 0.5 - kick * 0.05).addScaledVector(side, -0.13)
    to.y += 0.06 + kick * 0.03
    dir.y += kick * 0.22
    dir.normalize()
    palm.copy(side).negate().addScaledVector(dir, side.dot(dir)).normalize()
    body.reach('arm', 'r', to, pole.copy(side).multiplyScalar(0.7).add(hip.set(0, -1, 0)))
    body.grasp('r', dir, palm)
    if (Math.abs(twist) < 1.2) {
      to.addScaledVector(side, -0.035).addScaledVector(dir, 0.01)
      to.y -= 0.045
      body.reach('arm', 'l', to, pole.copy(side).multiplyScalar(-0.7).add(hip.set(0, -1, 0)))
      body.grasp('l', dir, palm.negate())
    }
  } else if (punch || guard) {
    for (const s of ['l', 'r'] as const) {
      const sign = s === 'r' ? 1 : -1, swing = punch && Math.sign(punch) === sign ? Math.sin(Math.min(1, Math.abs(punch)) * Math.PI) : 0
      if (swing) body.bow(0.1 * swing, -sign * 0.5 * swing)
      const from = shoulder(body, s)
      to.set(from.x * (0.75 - 0.75 * swing), from.y - 0.1 + swing * 0.1, from.z - 0.27 - swing * 0.32)
      body.reach('arm', s, to, pole.set(sign * 0.8, -0.8, 0.2))
      dir.set(-sign * 0.25 * (1 - swing), 0.35 * (1 - swing), -1).normalize()
      palm.set(-sign, 0, 0).addScaledVector(dir, sign * dir.x).normalize()
      body.grasp(s, dir, palm)
    }
  } else if (covered) {
    const from = shoulder(body, 'r')
    body.reach('arm', 'r', to.set(from.x - 0.05, from.y - 0.13, from.z - 0.25), pole.set(0.7, -1, 0.3))
    body.grasp('r', dir.set(-0.8, 0, -0.6), palm.set(-0.6, 0, 0.8))
  } else if (chop !== undefined) {
    body.bow(0.2)
    for (const s of ['l', 'r'] as const) { // one hand comes down as the other goes up
      const sign = s === 'r' ? 1 : -1, from = shoulder(body, s), up = Math.max(0, Math.sin(chop * Math.PI * 2 + (s === 'r' ? 0 : Math.PI)))
      body.reach('arm', s, to.set(sign * 0.12, from.y - 0.4 + up * 0.15, from.z - 0.34), pole.set(sign, -0.6, 0.5))
      body.grasp(s, dir.set(-sign * 0.25, -0.15 + up * 0.5, -1).normalize(), palm.set(-sign, 0, 0).addScaledVector(dir, sign * dir.x).normalize())
    }
  } else if (string !== undefined) {
    const pull = 0.5 + 0.5 * Math.sin(string * Math.PI * 2), r = shoulder(body, 'r')
    body.reach('arm', 'r', to.set(r.x - 0.08, r.y + 0.02 + 0.16 * (1 - pull), r.z - 0.42 + 0.12 * pull), pole.set(0.8, -0.8, 0.2))
    const l = shoulder(body, 'l')
    body.reach('arm', 'l', to.set(l.x + 0.12, l.y - 0.3, l.z - 0.27), pole.set(-0.8, -0.8, 0.2))
  } else if (snack) {
    const head = body.at[body.index.Head], from = shoulder(body, 'r'), k = ease(Math.min(1, Math.max(0, snack.bite)))
    to.set(from.x - 0.02, from.y - 0.24, from.z - 0.28).lerp(hip.set(head.x + 0.06, head.y - 0.03, head.z - 0.2), k)
    body.reach('arm', 'r', to, pole.set(0.8, -1, 0.2))
    body.grasp('r', dir.set(-0.75, 0.35, -0.55).normalize(), palm.set(-0.35, 0, 0.35).addScaledVector(dir, 0.35 * (dir.z - dir.x) * -1).normalize())
  } else if (hands) for (const s of ['l', 'r'] as const) {
    if (hands === 'wave' && s === 'l') continue
    const sign = s === 'r' ? 1 : -1, from = shoulder(body, s), head = body.at[body.index.Head]
    if (hands === 'head') to.set(head.x + sign * 0.13, head.y + 0.13, head.z + 0.02)
    else to.set(from.x + sign * 0.16, from.y + 0.36, from.z - 0.12)
    body.reach('arm', s, to, pole.set(sign, hands === 'head' ? 0.3 : -0.3, -0.35))
    dir.set(hands === 'head' ? -sign * 0.8 : 0, 1, 0).normalize()
    palm.set(0, 0, -1)
    body.grasp(s, dir, palm)
  }
  if (fall > 0) {
    const k = ease(Math.min(1, fall))
    if (!aim) for (const s of ['l', 'r'] as const) {
      const sign = s === 'r' ? 1 : -1, from = shoulder(body, s)
      to.set(from.x + sign * (0.12 + 0.24 * k), from.y - 0.42 + (s === 'r' ? 0.3 : 0.05) * k, from.z + (back ? 0.02 : -0.05))
      body.reach('arm', s, to, pole.set(sign, 0, back ? 0.2 : -0.2))
    }
    to.copy(body.at[body.index.foot_r]).add(hip.set(0.12 * k, 0.24 * k, -0.08 * k))
    body.reach('leg', 'r', to, pole.set(0.8, 0, -1))
    place.multiply(tilt.makeTranslation(0, 0.12 * k, 0)).multiply(tilt.makeRotationX((back ? 1 : -1) * k * Math.PI * 0.5))
  }
}
