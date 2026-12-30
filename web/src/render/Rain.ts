/** Falling rain: streaks in a box that moves along with the camera, and drops that burst on the ground around it. */
import { CustomBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3, type PerspectiveCamera, type Scene } from 'three'
import { NOISE, NOISE_MAP, SKY } from '../world/atmosphere'
import { AIR } from '../world/weather'
import { QUALITY } from '../quality'

const DROPS = QUALITY.handheld ? 1500 : 5200, SPLASHES = QUALITY.handheld ? 130 : 520
const COLOUR = /* glsl */ `
  /** Water takes on the light around it, and a little of the lamps at night. */
  vec3 lit(vec3 way) { return hazeColor(way) * mix(1.75, 1.45, morning) + vec3(0.17, 0.14, 0.105) * night + vec3(1.4, 1.5, 1.8) * FLASH; }`

function scatter(count: number, vertexShader: string, fragmentShader: string, uniforms: ShaderMaterial['uniforms']) {
  const quad = new PlaneGeometry(1, 1), geometry = new InstancedBufferGeometry(), seeds = new Float32Array(count * 3)
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random()
  geometry.index = quad.index
  geometry.attributes = { position: quad.attributes.position, uv: quad.attributes.uv, seed: new InstancedBufferAttribute(seeds, 3) }
  geometry.instanceCount = count
  const mesh = new Mesh(geometry, new ShaderMaterial({ side: DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { ...uniforms, uAir: AIR, tNoise: NOISE_MAP }, vertexShader, fragmentShader }))
  mesh.frustumCulled = false
  mesh.renderOrder = 6
  return mesh
}

export class Rain {
  private readonly uniforms = { uMoves: { value: new Vector3() }, uGround: { value: 0 }, uRoof: { value: 0 } }
  private readonly streaks
  private readonly splashes
  private readonly last = new Vector3()
  private readonly moves = this.uniforms.uMoves.value
  constructor(scene: Scene) {
    this.streaks = scatter(DROPS, /* glsl */ `
      attribute vec3 seed;
      uniform vec3 uMoves;
      uniform float uRoof;
      varying vec2 vAt;
      varying float vShows;
      varying vec3 vWay;
      ${SKY}
      const vec3 BOX = vec3(34.0, 20.0, 34.0);
      void main() {
        vec3 fall = vec3(1.6 + seed.y * 0.8, -11.5 - seed.x * 3.0, -1.1);
        vec3 p = seed * BOX + fall * SECONDS;
        p = mod(p - cameraPosition + BOX * 0.5, BOX) + cameraPosition - BOX * 0.5;
        vec3 streak = (fall - uMoves) * 0.045, view = p - cameraPosition;
        float far = length(view);
        vec3 side = normalize(cross(streak, view)) * (0.0042 + far * 0.00105);
        vWay = view / far;
        vAt = uv;
        // Fewer drops while it only drizzles, none right before the lens, and none under a roof.
        vShows = step(fract(seed.x * 7.3 + seed.z * 3.1), RAIN) * smoothstep(0.9, 2.4, far) * (1.0 - smoothstep(12.0, 17.0, far)) * mix(1.0, smoothstep(5.0, 8.0, far), uRoof);
        gl_Position = vShows <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p + streak * (uv.y - 0.5) + side * (uv.x - 0.5) * 2.0, 1.0);
      }`, /* glsl */ `
      varying vec2 vAt;
      varying float vShows;
      varying vec3 vWay;
      ${NOISE}
      ${SKY}
      ${COLOUR}
      void main() {
        float a = vShows * (1.0 - abs(vAt.x - 0.5) * 2.0) * smoothstep(0.0, 0.25, vAt.y) * smoothstep(1.0, 0.6, vAt.y) * 0.40;
        gl_FragColor = vec4(lit(vWay), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a);
      }`, this.uniforms)
    this.splashes = scatter(SPLASHES, /* glsl */ `
      attribute vec3 seed;
      uniform float uGround;
      varying vec2 vAt;
      varying vec2 vLife;
      varying vec3 vWay;
      ${NOISE}
      ${SKY}
      void main() {
        float beat = SECONDS * (2.6 + seed.y) + seed.x * 40.0, turn = floor(beat);
        vec2 spot = vec2(hash12(vec2(turn, seed.z * 913.0)), hash12(vec2(seed.x * 517.0, turn + 3.0))), ahead = -normalize(vec2(viewMatrix[0].z, viewMatrix[2].z) + 1e-5);
        // Most of them where the camera looks.
        vec2 p = cameraPosition.xz + ahead * 7.0 + (spot - 0.5) * 26.0;
        vLife = vec2(fract(beat), step(fract(seed.y * 9.7), RAIN));
        vAt = uv * 2.0 - 1.0;
        vec4 at = viewMatrix * vec4(p.x, uGround + 0.03, p.y, 1.0);
        vWay = vec3(ahead.x, 0.0, ahead.y);
        at.xy += vec2(position.x, position.y + 0.42) * (0.05 + 0.07 * seed.x) * vec2(1.25, 1.0);
        gl_Position = vLife.y < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * at;
      }`, /* glsl */ `
      varying vec2 vAt;
      varying vec2 vLife;
      varying vec3 vWay;
      ${NOISE}
      ${SKY}
      ${COLOUR}
      void main() {
        // A crown that opens and falls back, with a few drops thrown out of it.
        float t = vLife.x, w = 0.2 + 0.75 * t, up = vAt.y + 0.85, rim = abs(abs(vAt.x) - w * (0.55 + 0.45 * up)), high = 1.35 * t * (1.6 - 1.5 * t);
        float crown = smoothstep(0.17, 0.0, rim) * smoothstep(high + 0.05, high - 0.25, up) * smoothstep(-0.02, 0.06, up);
        vec2 q = vec2(abs(vAt.x) - w * 0.9, up - high * 1.25);
        crown += smoothstep(0.012, 0.002, dot(q, q)) + smoothstep(0.012, 0.002, dot(vec2(vAt.x, up - high * 1.5), vec2(vAt.x, up - high * 1.5)));
        float a = clamp(crown, 0.0, 1.0) * (1.0 - t) * 0.42;
        if (a < 0.01) discard;
        gl_FragColor = vec4(lit(vWay), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a);
      }`, this.uniforms)
    scene.add(this.streaks, this.splashes)
  }
  /** `ground` is how high the street is below the camera, `roofed` whether something covers it. */
  update(dt: number, camera: PerspectiveCamera, ground: number, roofed: boolean) {
    const { streaks, splashes, last, moves, uniforms } = this, { position: eye } = camera, falls = AIR.value[7] > 0.01
    streaks.visible = falls && eye.y < 600
    splashes.visible = falls && eye.y - ground < 9 && !roofed
    if (dt > 0) {
      const jump = last.distanceTo(eye) > 12
      moves.lerp(jump ? still : pace.copy(eye).sub(last).divideScalar(dt), jump ? 1 : 1 - Math.exp(-12 * dt)).clampLength(0, 34)
      last.copy(eye)
    }
    uniforms.uGround.value = ground
    uniforms.uRoof.value += (Number(roofed) - uniforms.uRoof.value) * Math.min(1, dt * 4)
  }
}
const pace = new Vector3(), still = new Vector3()
