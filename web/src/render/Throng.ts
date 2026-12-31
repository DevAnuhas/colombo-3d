/**
 * The crowd of a festival, seen from further away than a few steps: hundreds of simple figures in one draw call, which the graphics card
 * makes dance. `game/Party.ts` swaps those close to the player for real people in the same clothes.
 */
import { Color, CylinderGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3, type BufferGeometry, type Scene, BufferAttribute } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Pulse } from './stage'
import { persona } from './wardrobe'

export interface Figure { x: number; y?: number; z: number; heading: number; /** Seeds who they are. */ as: number; late: number; keen: number; style: number; stick?: number }

/** Standing 1.75 metres tall and looking along -z. `limb` says what it hangs from, `dye` what it is made of. */
function figure() {
  const part = (g: BufferGeometry, limb: number, dye: number) => {
    const n = g.attributes.position.count
    g.deleteAttribute('uv')
    g.setAttribute('limb', new BufferAttribute(new Float32Array(n).fill(limb), 1))
    g.setAttribute('dye', new BufferAttribute(new Float32Array(n).fill(dye), 1))
    return g
  }
  const tube = (top: number, bottom: number, length: number, sides: number, x: number, y: number) => new CylinderGeometry(top, bottom, length, sides, 1, true).translate(x, y, 0)
  const parts = [part(tube(0.17, 0.14, 0.58, 7, 0, 1.16).scale(1.12, 1, 0.68), 0, 1), part(tube(0.15, 0.15, 0.16, 7, 0, 0.86).scale(1, 1, 0.72), 0, 2), part(tube(0.05, 0.17, 0.07, 7, 0, 1.48).scale(1, 1, 0.7), 0, 1), part(tube(0.05, 0.055, 0.1, 5, 0, 1.53), 0, 0), part(new SphereGeometry(0.1, 7, 5).scale(0.88, 1.12, 1).translate(0, 1.64, -0.01), 1, 0), part(new SphereGeometry(0.108, 7, 4, 0, Math.PI * 2, 0, 1.7).scale(0.92, 1.1, 1).translate(0, 1.66, 0.018), 1, 3)]
  for (const s of [-1, 1]) {
    const leg = s < 0 ? 2 : 3, arm = s < 0 ? 4 : 5
    parts.push(part(tube(0.078, 0.052, 0.82, 5, s * 0.085, 0.43), leg, 2), part(tube(0.055, 0.045, 0.24, 5, s * 0.215, 1.31), arm, 1), part(tube(0.04, 0.032, 0.38, 4, s * 0.22, 1.02), arm, 0))
  }
  parts.push(part(new CylinderGeometry(0.013, 0.013, 0.24, 4).rotateX(Math.PI / 2).translate(0.22, 0.82, -0.08), 5, 4))
  return mergeGeometries(parts.map((g) => g.index ? g.toNonIndexed() : g))!
}

const STICKS = ['#39ffb0', '#ff3fa8', '#3fb4ff', '#ffd23f'].map((c) => new Color(c).multiplyScalar(2.6)), HAIR = new Color('#16110f'), SKIN = new Color('#9a6a4c')
const matrix = new Matrix4(), turned = new Quaternion(), UP = new Vector3(0, 1, 0), at = new Vector3(), size = new Vector3(), color = new Color()
const dye = (a: InstancedBufferAttribute, i: number, { r, g, b }: Color) => a.setXYZ(i, r, g, b)

export class Throng {
  private readonly mesh: InstancedMesh
  private readonly own: Record<'iTop' | 'iBottom' | 'iSkin' | 'iGlow' | 'iMove', InstancedBufferAttribute>
  private readonly u = { beat: { value: 0 }, mood: { value: new Vector3() }, away: { value: 0 }, scare: { value: 0 } }
  constructor(scene: Scene, most: number) {
    const geometry = figure(), own = (name: string, n: number) => { const a = new InstancedBufferAttribute(new Float32Array(most * n), n); geometry.setAttribute(name, a); return a }
    this.own = { iTop: own('iTop', 3), iBottom: own('iBottom', 3), iSkin: own('iSkin', 3), iGlow: own('iGlow', 3), iMove: own('iMove', 3) }
    const material = new MeshStandardMaterial({ roughness: 0.85 })
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.u)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', /* glsl */ `#include <common>
          attribute float limb, dye; attribute vec3 iTop, iBottom, iSkin, iGlow, iMove;
          uniform float beat, away, scare; uniform vec3 mood; // how loud, how much of that is new, and whether there is music
          varying vec3 vDye; varying float vGlow;
          mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }`)
        .replace('#include <beginnormal_vertex>', /* glsl */ `
          vec3 q = position, objectNormal = normal;
          float b = beat + iMove.x, s = sin(3.14159 * b), dip = abs(s), run = step(0.001, away), pace = sin(away * 13.0 + iMove.x * 40.0);
          float up = clamp((mood.x - 0.5) * 2.0 + iMove.z * 0.9 - 0.75 + mood.y * 0.8, 0.0, 1.0) * mood.z * (1.0 - run), go = mood.z * (1.0 - run);
          if (limb > 3.5) { // arms turn in the shoulder
            float side = limb < 4.5 ? -1.0 : 1.0, both = side < 0.0 && mod(iMove.y, 2.0) > 0.5 ? 0.15 : 1.0;
            vec3 c = vec3(side * 0.2, 1.42, 0.0);
            q -= c;
            mat2 x = rot(mix(0.1 + go * (0.55 + 0.3 * s * side), 2.6 + 0.25 * s, up * both) + run * side * pace * 0.9), z = rot(side * mix(0.12, -0.22, up * both));
            q.yz = x * q.yz; objectNormal.yz = x * objectNormal.yz;
            q.xy = z * q.xy; objectNormal.xy = z * objectNormal.xy;
            q += c;
          } else if (limb > 1.5) {
            float side = limb < 2.5 ? -1.0 : 1.0, lift = max(0.0, side * s) * go * (0.4 + 0.6 * iMove.z);
            q.z -= (0.85 - q.y) * (lift * 0.22 - run * side * pace * 0.55);
            q.y += lift * 0.07 * (1.0 - q.y);
          }
          float high = smoothstep(0.1, 1.0, q.y);
          mat2 twist = rot(0.22 * s * go * high * (mod(iMove.y, 3.0) - 1.0));
          q.xz = twist * q.xz; objectNormal.xz = twist * objectNormal.xz;
          q.x += 0.05 * s * go * high;
          q.z -= 0.05 * dip * go * high;
          q.y -= (0.05 * dip * go) * high;
          if (limb > 0.5 && limb < 1.5) q.z -= 0.03 * dip * go; // the head nods
          if (run > 0.5) { // off to the side they are on, past the player, and out
            vec2 to = normalize(vec2(instanceMatrix[3].x < scare ? -1.0 : 1.0, 0.25 + 0.7 * fract(iMove.z * 7.0)));
            vec2 f = vec2(dot(to, normalize(instanceMatrix[0].xz)), dot(to, normalize(instanceMatrix[2].xz))), r = vec2(-f.y, f.x);
            q.xz = q.x * r - q.z * f + f * away * (4.2 + iMove.z * 1.5);
            objectNormal.xz = objectNormal.x * r - objectNormal.z * f;
            q *= step(away, 8.0);
          }
          if (dye > 3.5) q = mix(vec3(0.0, 1.0, 0.0), q, step(0.01, iGlow.r + iGlow.g + iGlow.b) * mood.z * (1.0 - run));
          vGlow = dye > 3.5 ? 1.0 : 0.0;
          vDye = dye < 0.5 ? iSkin : dye < 1.5 ? iTop : dye < 2.5 ? iBottom : dye < 3.5 ? vec3(${HAIR.toArray().map((v) => v.toFixed(4)).join()}) : iGlow;
          vDye *= mix(0.5, 1.0, smoothstep(0.0, 1.1, position.y));`)
        .replace('#include <begin_vertex>', 'vec3 transformed = q;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDye;\nvarying float vGlow;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vDye;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vDye * mix(0.115 * night, 1.0, vGlow);')
    }
    material.customProgramCacheKey = () => 'throng'
    this.mesh = new InstancedMesh(geometry, material, most)
    this.mesh.frustumCulled = false // it is one crowd, and hidden as a whole when nobody is near
    this.mesh.count = 0
    this.mesh.visible = false
    scene.add(this.mesh)
  }
  /** Who is there. */
  put(list: Figure[]) {
    const { mesh, own } = this
    mesh.count = 0
    for (const f of list) {
      const i = mesh.count++, who = persona(f.as, 'rave')
      mesh.setMatrixAt(i, matrix.compose(at.set(f.x, f.y ?? 0, f.z), turned.setFromAxisAngle(UP, -f.heading), size.setScalar(who.scale * 1.03)))
      dye(own.iTop, i, color.set(who.dyes[0]))
      dye(own.iBottom, i, color.set(who.dyes[1]))
      own.iSkin.setXYZ(i, SKIN.r * who.skin[0], SKIN.g * who.skin[1], SKIN.b * who.skin[2])
      if (f.stick === undefined) own.iGlow.setXYZ(i, 0, 0, 0)
      else dye(own.iGlow, i, STICKS[f.stick])
      own.iMove.setXYZ(i, f.late, f.style, f.keen)
    }
    mesh.instanceMatrix.needsUpdate = true
    for (const a of Object.values(own)) a.needsUpdate = true
  }
  /** `away` is how many seconds ago they began to run, or 0, and `scare` the x of what they run from. */
  update(shown: boolean, { beat, level, drop, on }: Pulse, away: number, scare: number) {
    this.mesh.visible = shown && this.mesh.count > 0 && away < 8
    this.u.beat.value = beat % 4096
    this.u.mood.value.set(level, drop, on)
    this.u.away.value = away
    this.u.scare.value = scare
  }
}
