/** The show at a party: beams and lasers in the haze, lamps, pools of light on the floor and the screens. All of it moves with the music. */
import { AdditiveBlending, CanvasTexture, Color, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, ShaderMaterial, SRGBColorSpace, Vector3, Vector4, type InstancedMesh, type Scene } from 'three'
import { PILLARS } from '../world/festival'
import { from, PARK, type Venue } from '../world/venues'
import { MIRRORED } from '../world/water'
import { glow, type Wash } from './StreetLights'

/** What the music does right now. */
export interface Pulse {
  /** Beats since the set began. */
  beat: number
  /** How full the music is, from 0 to 1, how much of that is new, and how much of the show is switched on. */
  level: number
  drop: number
  on: number
}
export type Show = 'beach' | 'yard' | 'night'
type Lamp = [ahead: number, right: number, y: number]

const BEAMS = 72
const span = (n: number, wide: number) => Array.from({ length: n }, (_, i) => (i / (n - 1) - 0.5) * wide)
/** `half` is how far to the side the outer lamps hang, `reach` how far a beam is seen, `wash` where the one real lamp is, what it points at and how strong it is. */
const lamps: Record<Show, { heads: Lamp[]; laser: Lamp; half: number; reach: number; wash: [ahead: number, up: number, to: number, power: number] }> = {
  beach: { heads: [...span(8, 16).map((r): Lamp => [-0.4, r, 9.2]), ...span(6, 15).map((r): Lamp => [-7.4, r, 8]), ...[-1, 1].flatMap((s) => [1.6, 4.4, 7.2].map((y): Lamp => [-0.2, s * 9.7, y]))], laser: [-7, 0, 8.4], half: 9, reach: 46, wash: [3, 17, 17, 340] },
  yard: { heads: [...span(5, 18).map((r): Lamp => [8, r, 6.4]), ...span(5, 18).map((r): Lamp => [16, r, 6.4]), ...span(4, 14).map((r): Lamp => [1, r, 6])], laser: [1.2, 0, 5.6], half: 9, reach: 26, wash: [3, 6.2, 14, 420] },
  night: { heads: [...span(10, 25).map((r): Lamp => [-0.4, r, 13.4]), ...span(8, 23).map((r): Lamp => [-9.4, r, 11.3]), ...[-1, 1].flatMap((s) => [3, 6.5, 10].map((y): Lamp => [-0.2, s * 13.9, y])), ...span(6, 18).map((r): Lamp => [-7.6, r, 1.8])], laser: [-9.2, 0, 10.6], half: 13, reach: 74, wash: [2, 23, 19, 520] },
}
/** Two colours at a time, eight bars each. */
const palettes: Record<Show, [string, string][]> = {
  beach: [['#18d8ff', '#ff3d9a'], ['#ffa22e', '#ff4a6a'], ['#5b7bff', '#dff4ff'], ['#2affb4', '#8d5bff']],
  yard: [['#ff1a1a', '#ff5a1a'], ['#ff1a2a', '#ffffff'], ['#ff2200', '#3550ff'], ['#ff1a1a', '#ff1a1a']],
  night: [['#18e08c', '#e8fff4'], ['#1fa8ff', '#18e0b0'], ['#ffb14a', '#ff5a7a'], ['#8a5bff', '#22e8a8'], ['#e8fff4', '#18e08c']],
}

/** Ribbons of light between two points that always show their broad side. */
function ribbons() {
  const g = new InstancedBufferGeometry(), plane = new PlaneGeometry(2, 1).translate(0, 0.5, 0)
  g.index = plane.index
  g.setAttribute('position', plane.attributes.position)
  for (const [name, size] of [['aFrom', 3], ['aTo', 3], ['aTint', 3], ['aWide', 2]] as const) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(BEAMS * size), size))
  g.instanceCount = 0
  const mesh = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2,
    vertexShader: /* glsl */ `
      attribute vec3 aFrom, aTo, aTint; attribute vec2 aWide;
      varying vec2 at; varying vec3 tint; varying float thin;
      void main() {
        vec3 a = (viewMatrix * vec4(aFrom, 1.0)).xyz, b = (viewMatrix * vec4(aTo, 1.0)).xyz;
        float t0 = 0.0, t1 = 1.0, low = min(-0.6, max(a.z, b.z)); // only what is in front of the eye
        if (a.z > low) t0 = (low - a.z) / (b.z - a.z);
        if (b.z > low) t1 = (low - a.z) / (b.z - a.z);
        float t = mix(t0, t1, position.y);
        vec3 p = mix(a, b, t);
        vec3 side = cross(normalize(b - a), normalize(-p));
        float w = mix(aWide.x, aWide.y, t), px = -p.z * 0.0011; // a laser is never thinner than a pixel, only fainter
        thin = min(1.0, w / px) * smoothstep(1.5, 14.0, length(p)) * (min(a.z, b.z) > -0.6 ? 0.0 : 1.0); // haze right before the eye is not seen as a beam
        p += side / max(length(side), 0.15) * position.x * max(w, px);
        at = vec2(position.x, t); tint = aTint;
        gl_Position = projectionMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 at; varying vec3 tint; varying float thin;
      void main() { float x = 1.0 - abs(at.x); gl_FragColor = vec4(tint * thin * x * x * (1.0 - at.y) * (1.0 - 0.55 * at.y), 1.0); }`,
  }))
  mesh.frustumCulled = false
  mesh.layers.enable(MIRRORED)
  return mesh
}

/** The name of the party, white on black, for the screens, or in one line for a sign. */
function lettering(words: string, small = '') {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, map = new CanvasTexture(canvas)
  canvas.width = 1024
  canvas.height = small ? 488 : 160
  const draw = () => {
    c.fillStyle = '#000'
    c.fillRect(0, 0, 1024, canvas.height)
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (!small) {
      c.font = '800 118px "Archivo Variable", sans-serif'
      c.fillText(words, 512, 86)
      map.needsUpdate = true
      return
    }
    const lines = words.split(' '), tall = lines.length > 1 ? 178 : 300
    c.font = `800 ${tall}px "Archivo Variable", sans-serif`
    lines.forEach((line, i) => c.fillText(line, 512, 210 + (i - (lines.length - 1) / 2) * tall * 0.94))
    c.font = '600 42px "Archivo Variable", sans-serif'
    c.fillText(small, 512, 430)
    map.needsUpdate = true
  }
  draw()
  void document.fonts?.load('800 132px "Archivo Variable"').then(draw)
  map.colorSpace = SRGBColorSpace
  return map
}
function screen(show: Show) {
  return new ShaderMaterial({
    uniforms: {
      words: { value: show === 'beach' ? lettering('LAGOON NIGHTS', 'GOLDEN BEACH · PORT CITY COLOMBO') : show === 'yard' ? lettering('269', 'UNDERGROUND') : lettering('TILL SUNRISE', 'BEACH PARK · PORT CITY COLOMBO') },
      beat: { value: 0 }, level: { value: 0 }, on: { value: 0 }, a: { value: new Color() }, b: { value: new Color() }, shape: { value: 2 }, part: { value: new Vector4(0, 0, 1, 1) },
    },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 at;
      uniform sampler2D words; uniform float beat, level, on, shape; uniform vec3 a, b;
      void main() {
        vec2 p = (at - 0.5) * vec2(shape, 1.0);
        float kick = exp(-4.0 * fract(beat)), bars = floor(beat / 32.0), scene = mod(bars, 4.0), r = length(p), turn = atan(p.y, p.x), light = 0.0, mixes = at.x;
        ${show === 'beach' ? /* glsl */ `
        if (scene < 1.0) { // the sun goes down behind waves
          float sun = smoothstep(0.012, 0.0, length(p - vec2(0.0, 0.05)) - 0.27 - 0.03 * kick);
          sun *= step(0.42, fract(p.y * 16.0 + beat * 0.12) + smoothstep(-0.2, 0.25, p.y));
          float sea = step(p.y, -0.14) * smoothstep(0.75, 1.0, sin(p.y * 90.0 + sin(p.x * 9.0 + beat * 0.8) * 2.2 + beat));
          light = sun + sea * 0.7; mixes = p.y * 2.0 + 0.6;
        } else if (scene < 2.0) { // rings run outwards
          light = smoothstep(0.55, 1.0, sin(r * 30.0 - beat * 3.14159)) * (0.4 + 0.6 * kick) * smoothstep(1.3, 0.2, r); mixes = r * 1.3;
        } else if (scene < 3.0) { // hills roll by
          for (float i = 0.0; i < 5.0; i++) { float y = -0.36 + i * 0.13 + 0.06 * sin(p.x * (3.0 + i) + beat * (0.3 + 0.1 * i) + i * 2.0); light += smoothstep(0.012, 0.0, abs(p.y - y)) * (0.5 + 0.5 * kick); }
          mixes = at.y;
        } else { // columns, as high as the music is loud
          float n = floor(at.x * 24.0), h = 0.15 + 0.75 * level * abs(sin(n * 1.7 + floor(beat * 2.0) * 0.9)) * (0.55 + 0.45 * kick);
          light = step(at.y, h) * step(0.18, fract(at.x * 24.0)) * step(0.2, fract(at.y * 18.0)); mixes = at.y * 1.2;
        }` : show === 'night' ? /* glsl */ `
        if (shape < 0.2) { // the seam of a pillar: light climbs with every beat, and all of it is lit on a drop
          light = 0.25 + 1.1 * smoothstep(0.35, 0.0, abs(fract(at.y * 1.4 - beat * 0.25) - 0.5)) + level * kick * 0.8; mixes = 0.15;
        } else if (scene < 1.0) { // a world with a ring comes up behind the horizon
          vec2 c = p - vec2(0.0, -0.1 + 0.02 * sin(beat * 0.2)); float d = length(c), ring = length(c * vec2(0.62, 2.6));
          light = smoothstep(0.012, 0.0, abs(d - 0.27)) + smoothstep(0.27, 0.05, length(c - vec2(0.09, 0.08))) * step(d, 0.27) * 0.55;
          light += step(0.3, ring) * step(ring, 0.42) * step(0.35, fract(ring * 60.0)) * (c.y < 0.0 || d > 0.27 ? 0.8 : 0.0) * (0.5 + 0.5 * kick);
          light += step(0.997, fract(sin(dot(floor(at * vec2(150.0, 82.0)), vec2(12.99, 78.23))) * 43758.5)); mixes = d * 1.7;
        } else if (scene < 2.0) { // gates, one inside the other, fly towards one
          vec2 g = abs(p) * vec2(1.0, 1.35); float depth = 0.32 / max(max(g.x, g.y), 0.02) + beat * 0.25;
          light = smoothstep(0.8, 0.98, fract(depth)) * (0.45 + 0.55 * kick) * smoothstep(0.03, 0.2, max(g.x, g.y)); mixes = fract(depth * 0.5);
        } else if (scene < 3.0) { // curtains of light
          for (float i = 0.0; i < 4.0; i++) { float x = p.x * (1.4 + i * 0.5) + sin(p.y * 2.0 + beat * 0.16 + i) * 0.35 + beat * 0.03 * (i - 1.5); light += pow(0.5 + 0.5 * sin(x * 9.0 + i * 1.7), 7.0) * (0.3 + 0.25 * kick) * smoothstep(-0.55, 0.3, p.y + 0.12 * sin(x * 3.0)); }
          mixes = at.y + 0.2 * sin(p.x * 3.0);
        } else { // one line that dances
          float w = 0.0; for (float i = 1.0; i < 5.0; i++) w += sin(p.x * i * 4.3 + beat * (0.7 + i * 0.31)) / i;
          for (float i = 0.0; i < 7.0; i++) light += smoothstep(0.011, 0.0, abs(p.y - w * (0.03 + 0.022 * i) * (0.3 + level) * (0.7 + 0.5 * kick))) * (1.0 - i * 0.12);
          mixes = abs(p.x);
        }` : /* glsl */ `
        if (scene < 2.0) { // a tunnel
          float depth = 0.35 / max(r, 0.03) + beat * 0.5;
          light = step(0.5, fract(depth)) * step(0.5, fract(turn / 3.14159 * 4.0 + depth * 0.25)) * smoothstep(0.02, 0.4, r) * (0.35 + 0.65 * kick);
        } else light = step(0.6, fract(at.y * 9.0 + floor(beat) * 0.37)) * step(0.35, fract(sin(floor(at.y * 9.0) * 41.0 + floor(beat * 2.0)) * 97.0)) * (0.3 + 0.7 * kick);
        mixes = r;`}
        vec3 color = mix(a, b, clamp(mixes, 0.0, 1.0)) * light * (0.35 + 0.65 * level);
        float name = texture2D(words, (at - 0.5) / (1.0 + 0.04 * kick) + 0.5).r * step(mod(beat, 64.0), 16.0) * step(1.0, shape) * step(shape, 3.0);
        color = mix(color, vec3(1.0), name);
        vec2 dots = smoothstep(vec2(0.0), vec2(0.35), 0.5 - abs(fract(at * vec2(shape, 1.0) * 96.0) - 0.5)); // it is made of dots
        float near = 1.0 - smoothstep(0.25, 0.7, length(fwidth(at * vec2(shape, 1.0) * 96.0)));
        color *= mix(0.8, dots.x * dots.y * 1.25, near);
        gl_FragColor = vec4(color * on * 1.7 + 0.004, 1.0);
      }`,
  })
}

const matrix = new Matrix4(), way = new Vector3(), color = new Color(), one = new Color(), two = new Color(), UP = new Vector3(0, 1, 0), turned = new Quaternion()

export class Stage {
  private readonly beams = ribbons()
  private readonly halos = glow(true)
  private readonly pools = glow(false)
  private readonly screens: Partial<Record<Show, Mesh<PlaneGeometry, ShaderMaterial>[]>> = {}
  /** What the one real lamp does to the crowd. */
  readonly wash: Wash = { from: new Vector3(), to: new Vector3(), color: new Color(), power: 0 }
  /** Of the venues it is given one at a time has its show. */
  constructor(scene: Scene, private readonly venues: Partial<Record<Show, Venue>>) {
    const put = (show: Show, material: ShaderMaterial, wide: number, high: number, ahead: number, right: number, y: number, turn = 0) => {
      const mesh = new Mesh(new PlaneGeometry(wide, high), material), venue = venues[show]!, [x, z] = from(venue, ahead, right)
      mesh.position.set(x, y, z)
      mesh.quaternion.copy(turned.setFromAxisAngle(UP, Math.PI - venue.heading + turn))
      mesh.layers.enable(MIRRORED)
      scene.add(mesh)
      return mesh
    }
    const made = (show: Show, shape: number) => { const material = screen(show); material.uniforms.shape.value = shape; return material }
    if (venues.beach) {
      const big = made('beach', 2.1), narrow = made('beach', 0.42), booth = made('beach', 3.5)
      this.screens.beach = [put('beach', big, 12, 5.6, -8.2, 0, 4.9), put('beach', narrow, 2.35, 5.6, -7.6, -7.9, 4.9, -0.3), put('beach', narrow, 2.35, 5.6, -7.6, 7.9, 4.9, 0.3), put('beach', booth, 3.3, 0.95, -2.85, 0, 2.42)]
    }
    if (venues.yard) this.screens.yard = [put('yard', made('yard', 2.2), 8.4, 3.8, 0.25, 0, 4.5)]
    if (venues.night) {
      const sign = new Mesh(new PlaneGeometry(9.4, 1.47), new MeshBasicMaterial({ map: lettering('TILL SUNRISE') })), [x, z] = from(venues.night, PARK.end + 0.08, 0) // over the gate
      sign.position.set(x, 6.5, z)
      sign.quaternion.setFromAxisAngle(UP, Math.PI - venues.night.heading)
      scene.add(sign)
      const seam = made('night', 0.05)
      this.screens.night = [put('night', made('night', 1.82), 12, 6.6, -9.7, 0, 7.1), put('night', made('night', 4.6), 4.3, 0.95, -3.45, 0, 2.82), ...PILLARS.map(([right, behind, high]) => put('night', seam, 0.34, high - 4, -(behind - 0.98), right, high / 2 + 0.55))]
    }
    for (const mesh of [this.halos, this.pools]) mesh.layers.enable(MIRRORED)
    scene.add(this.beams, this.halos, this.pools)
  }

  /** `night` dims the beams while the sky is still bright. */
  update(show: Show | null, pulse: Pulse, night: number) {
    const { beams, halos, pools, wash } = this, on = show ? pulse.on : 0, venue = show && this.venues[show]
    for (const [name, list] of Object.entries(this.screens)) for (const { material: { uniforms: u } } of list) u.on.value = name === show ? on : 0
    beams.visible = halos.visible = pools.visible = on > 0.01
    wash.power = 0
    if (!show || !venue || on < 0.01) return
    const { beat, level, drop } = pulse, { heads, laser, half, reach: long, wash: lamp } = lamps[show], bar = beat / 4, kick = Math.exp(-4 * (beat % 1)), eight = Math.floor(bar / 8), pair = palettes[show][eight % palettes[show].length], inside = show === 'yard'
    one.set(pair[0])
    two.set(pair[1])
    for (const { material: { uniforms: u } } of this.screens[show]!) { u.beat.value = beat; u.level.value = level; u.a.value.copy(one); u.b.value.copy(two) }
    const { attributes: at } = beams.geometry, [a, b, tint, wide] = [at.aFrom, at.aTo, at.aTint, at.aWide], haze = on * (0.25 + 0.75 * night)
    let n = 0
    halos.count = pools.count = 0
    const spot = (mesh: InstancedMesh, x: number, y: number, z: number, r: number, c: Color, power: number) => { mesh.setMatrixAt(mesh.count, matrix.makeScale(r, 1, r).setPosition(x, y, z)); mesh.setColorAt(mesh.count++, color.copy(c).multiplyScalar(power)) }
    const beam = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w0: number, w1: number, c: Color, power: number) => {
      a.setXYZ(n, x0, y0, z0)
      b.setXYZ(n, x1, y1, z1)
      tint.setXYZ(n, c.r * power, c.g * power, c.b * power)
      wide.setXY(n++, w0, w1)
    }
    // Lamps with a mind of their own: a sweep, a fan, circles, or straight ahead, eight bars each.
    const figure = (eight + (inside ? 1 : 0)) % 4, floor = 0.14
    heads.forEach(([ahead, right, y], i) => {
      const [x, z] = from(venue, ahead, right), u = right / half, t = bar * Math.PI * 0.5, side = i % 2 ? 1 : -1
      const yaw = figure === 0 ? Math.sin(t * 0.5 + u * 0.6) * 0.8 : figure === 1 ? u * (0.5 + 0.45 * Math.sin(t * 0.5)) : figure === 2 ? Math.cos(t + i * 0.8) * 0.45 : side * 0.18 * Math.sin(t)
      const pitch = figure === 0 ? -0.2 + 0.16 * Math.cos(t + i) : figure === 1 ? 0.12 + 0.34 * Math.sin(t * 0.5 + 1) : figure === 2 ? -0.12 + Math.sin(t + i * 0.8) * 0.3 : -0.28 + 0.3 * (i % 3) - (inside ? 0.3 : 0)
      // Quiet parts leave only a few of them on; on a drop all of them come up with the kick.
      const share = level > 0.7 ? 0.55 + 0.45 * kick : i % 3 === Math.floor(beat / 4) % 3 ? 0.55 : level > 0.4 ? 0.22 : 0.06, power = haze * share * (1 + drop * 0.8), c = i % 2 ? two : one
      const tilt = inside ? Math.min(pitch, 0.02) - 0.25 : pitch, flat = Math.cos(tilt), [dx, dz] = from({ x: 0, z: 0, heading: venue.heading + yaw }, 1, 0)
      way.set(dx * flat, Math.sin(tilt), dz * flat)
      const reach = way.y < -0.02 ? Math.min(long, (y - floor) / -way.y) : long
      beam(x, y, z, x + way.x * long, y + way.y * long, z + way.z * long, 0.12, long * 0.055, c, power * (inside ? 0.5 : 0.42))
      if (reach < long) spot(pools, x + way.x * reach, floor + 0.03, z + way.z * reach, 1.4 + reach * 0.075, c, power * 5)
      spot(halos, x + way.x * 0.3, y, z + way.z * 0.3, 0.75, c, power * 1.7)
    })
    // A fan of lasers when it gets loud.
    const fan = Math.max(0, Math.min(1, (level - 0.62) * 5)) * on
    if (fan > 0.01) {
      const [x, z] = from(venue, laser[0], laser[1]), count = 22, open = 0.35 + 0.6 * Math.abs(Math.sin(bar * Math.PI * 0.25)), lift = 0.02 + 0.13 * Math.sin(bar * Math.PI * 0.5)
      for (let i = 0; i < count; i++) {
        if (figure === 3 && (i + Math.floor(beat * 2)) % 4 > 1) continue
        const [dx, dz] = from({ x: 0, z: 0, heading: venue.heading + ((i / (count - 1)) * 2 - 1) * open }, 1, 0), y1 = lift + (figure === 2 ? 0.1 * Math.sin(i * 0.9 + beat) : 0)
        const far = inside ? 40 : 120
        beam(x, laser[2], z, x + dx * far, Math.max(0.2, laser[2] + (inside ? Math.min(0.02, y1) - 0.06 : y1) * far), z + dz * far, 0.012, 0.03, one, fan * haze * 2.4)
      }
    }
    // Everything flashes white with the first beat of a drop, never faster than twice a second.
    if (drop > 0.05) for (const [ahead, right, y] of heads.slice(0, 6)) { const [x, z] = from(venue, ahead, right); spot(halos, x, y, z, 1.7, color.set('#ffffff').clone(), drop * kick * on * 1.5) }
    // And at the festival mist shoots up along the edge of the stage.
    if (show === 'night' && drop > 0.15) for (const right of span(6, 24)) { const [x, z] = from(venue, 0.7, right), up = 7.5 * Math.min(1, drop * 1.6); beam(x, 1.6, z, x, 1.6 + up, z, 0.16, 1.1, color.set('#dff8ee').clone(), on * drop * 0.5) }
    beams.geometry.instanceCount = n
    for (const attribute of [a, b, tint, wide]) (attribute as InstancedBufferAttribute).needsUpdate = true
    for (const mesh of [halos, pools]) {
      mesh.material.uniforms.power.value = 1
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
    const [fx, fz] = from(venue, lamp[0], 0), [tx, tz] = from(venue, lamp[2], 0)
    wash.from.set(fx, lamp[1], fz)
    wash.to.set(tx, 1, tz)
    wash.color.copy(one).lerp(two, 0.5 + 0.5 * Math.sin(bar * Math.PI * 0.5)).lerp(color.set('#ffffff'), inside ? 0.22 : 0.12)
    // Dry sand throws most of it back: any brighter and the ground itself glows, which fogs the whole picture.
    wash.power = on * lamp[3] * (inside ? 0.35 + 0.65 * level : 0.55 + 0.45 * level) * (0.6 + 0.4 * kick)
  }
}
