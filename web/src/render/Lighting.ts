import {
  BackSide,
  Color,
  CubeCamera,
  FogExp2,
  HalfFloatType,
  HemisphereLight,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLCubeRenderTarget,
  type WebGLRenderer,
} from 'three'
import { SunLight } from 'three/addons/lights/SunLight.js'
import { NOISE, NOISE_MAP, SKY } from '../world/atmosphere'
import { AIR, smooth, sunAt, Weather } from '../world/weather'
import { QUALITY } from '../quality'
import { MIRRORED } from '../world/water'

const DOME_VERTEX = 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'

function dome(reflection: boolean) {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: !reflection,
    defines: { STEPS: reflection || mobile ? 5 : 9, ...(reflection && { REFLECTION: '' }) },
    uniforms: { tNoise: NOISE_MAP, uAir: AIR },
    vertexShader: DOME_VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      ${NOISE}
      ${SKY}
      /** How thick the clouds are at a place over the city, h of the way up through them. */
      float cloud(vec2 p, float h, float cover) {
        float mass = fbm(p * 0.9 + vec2(4.0, 1.0)) * 0.78 + fbm(p * 3.1 - DRIFT * 0.7) * 0.22;
        float bulge = mix(4.0 * h * (1.0 - h), 1.0 - h * h * 0.6, STORM); // cumulus are fat in the middle, rain clouds hang low
        return clamp((mass - cover + 0.17 * (bulge - 1.0)) * mix(6.5, 4.0, STORM), 0.0, 1.0);
      }
      void main() {
        vec3 d = normalize(vDir);
        float g = max(dot(d, GLOW_DIR), 0.0), m = max(dot(d, SUN_DIR), 0.0);
        vec3 c = skyColor(d);
        vec2 q = vec2(atan(d.z, d.x) * 5.0, d.y * 15.0);
        c += vec3(step(0.9985, hash12(floor(q * 43.0))) * smoothstep(0.13, 0.5, d.y) * 0.38 * smoothstep(0.55, 1.0, night) * (1.0 - STORM));
        float open_ = 1.0 - STORM, clear = 1.0;
        vec3 disc = (1.0 - night) * vec3(16.0, 10.0, 5.0) * smoothstep(0.99976, 0.99991, g) + (1.0 - night) * vec3(1.4, 0.9, 0.45) * pow(g, 900.0) + smoothstep(0.6, 1.0, night) * (vec3(1.9, 2.4, 3.3) * smoothstep(0.99976, 0.99991, m) + vec3(0.07, 0.12, 0.2) * pow(m, 900.0));
        if (d.y > 0.004) {
          // Look up through a layer of clouds, a step at a time, and see at each how much of the sun gets there.
          float cover = mix(0.545, 0.30, smoothstep(0.0, 0.85, STORM)), low = 1.0 - smoothstep(0.0, 0.34, GLOW_DIR.y);
          vec2 sun = SUN_DIR.xz / (max(SUN_DIR.y, 0.0) + 0.30) * 0.16;
          vec3 bright = mix(mix(vec3(1.72, 1.16, 0.74), vec3(1.9, 0.72, 0.36), low), vec3(1.42, 1.42, 1.44), morning), dark = mix(mix(vec3(0.40, 0.38, 0.49), vec3(0.34, 0.25, 0.40), low), vec3(0.50, 0.57, 0.68), morning);
          bright = mix(bright, vec3(0.050, 0.062, 0.092), night) * (1.0 - 0.72 * STORM);
          dark = mix(mix(dark, vec3(0.012, 0.016, 0.034), night), GREY * (0.56 - 0.22 * RAIN), STORM * 0.9);
          bright += (1.0 - night) * open_ * vec3(1.5, 0.9, 0.42) * pow(g, 7.0); // silver linings
          vec3 sum = vec3(0.0);
          float jitter = hash12(gl_FragCoord.xy);
          for (int i = 0; i < STEPS; i++) {
            float h = (float(i) + jitter) / float(STEPS);
            vec2 p = d.xz * (1.35 + 0.42 * h) / (d.y + 0.13) + vec2(DRIFT, DRIFT * 0.35);
            float thick = cloud(p, h, cover);
            if (thick < 0.01) continue;
            float shade = cloud(p + sun, min(1.0, h + 0.3), cover) * 1.5 + thick * 0.6 * (1.0 - h);
            vec3 tone = mix(dark, bright, exp(-shade * 1.35)) * (0.86 + 0.28 * h) + vec3(0.9, 1.0, 1.35) * FLASH * thick;
            float hides = 1.0 - exp(-thick * mix(6.5, 9.0, STORM) / float(STEPS) * 1.6);
            sum += clear * hides * tone;
            clear *= 1.0 - hides;
            if (clear < 0.03) break;
          }
          float far = smoothstep(0.01, 0.20, d.y); // clouds sink into the haze at the horizon
          c = c * mix(1.0, clear, far) + sum * far;
          clear = mix(1.0, clear, far);
        }
        #ifdef REFLECTION
          // What glass and water see below and just above the horizon: streets, and a line of buildings.
          float a = atan(d.z, d.x) * 14.0, roof = 0.03 + 0.10 * hash12(vec2(floor(a), 3.0)) * hash12(vec2(floor(a * 0.37), 7.0));
          vec3 town = mix(vec3(0.22, 0.20, 0.18), vec3(0.46, 0.39, 0.32), hash12(vec2(floor(a), 1.0))) * (0.6 + 0.6 * max(dot(d, -SUN_DIR), 0.0));
          c = mix(c, town * (1.0 - night * 0.91), (1.0 - smoothstep(roof - 0.004, roof + 0.004, d.y)) * 0.75);
          c = mix(c, vec3(0.24, 0.21, 0.17) * (1.0 - night * 0.95), smoothstep(0.0, -0.05, d.y));
        #else
          c = mix(c, hazeColor(d) , smoothstep(0.0, -0.02, d.y));
        #endif
        c += disc * clear * clear * step(0.0, d.y);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

export const times = ['Morning', 'Noon', 'Golden Hour', 'Sunset', 'Night'] as const
const HOURS: Record<(typeof times)[number], number> = { Morning: 9, Noon: 12.4, 'Golden Hour': 16.5, Sunset: 17.75, Night: 21.5 }
const HOUR = 60 // seconds; the nights pass faster
const FRESH = 1.6 // seconds between two pictures of the sky for glass and paint
export type Quality = 'High' | 'Medium' | 'Low'
export const mobile = QUALITY.handheld

const moon = new Vector3(-0.32, 0.66, -0.68).normalize()
const daylight = new Color('#fff1d8'),
  sunset = new Color('#ffb064'),
  ember = new Color('#ff6a2c'),
  lunar = new Color('#9abaff'),
  dull = new Color('#c3ccd6'),
  above = new Color('#bdd8ff'),
  below = new Color('#c89b71'),
  puddle = new Color('#7d8086')

export class Lighting {
  /** The time of day. */
  hour: number = HOURS.Morning
  /** How fast it passes: slower where nobody watches the clock. */
  pace = 1
  readonly weather = new Weather()
  private readonly sun = new SunLight()
  private readonly bounce = new HemisphereLight('#bdd8ff', '#c89b71')
  private readonly sky = new Mesh(new SphereGeometry(6000, 48, 24), dome(false))
  private readonly fog = new FogExp2(0xffffff)
  private readonly surroundings = new Scene()
  private readonly cube = new WebGLCubeRenderTarget(mobile ? 64 : 128, { type: HalfFloatType })
  private readonly probe = new CubeCamera(1, 8000, this.cube)
  private readonly generator: PMREMGenerator
  private readonly target: WebGLCubeRenderTarget
  private readonly baked = { hour: -1, storm: -1, rain: -1, wait: 0 }
  /** How far shadows reach for somebody on the street. */
  private near = 310
  night = 0

  constructor(
    private scene: Scene,
    private renderer: WebGLRenderer,
  ) {
    scene.fog = this.fog
    this.sky.renderOrder = -1
    this.sky.frustumCulled = false
    for (const obj of [this.sky, this.sun, this.bounce]) {
      obj.layers.enable(MIRRORED)
      scene.add(obj)
    }
    this.surroundings.add(new Mesh(this.sky.geometry, dome(true)))
    this.sun.castShadow = true
    this.shift()
    this.generator = new PMREMGenerator(renderer)
    this.probe.update(renderer, this.surroundings)
    this.target = this.generator.fromCubemap(this.cube.texture)
    scene.environment = this.target.texture
    this.update(0, this.sky.position)
  }

  // Three's SunLightShadow fits and texel-snaps two overlapping CSM frusta.
  // Shorter reach reduces the near split from ~160 m to ~80 m on High.
  quality(quality: Quality) {
    const shadow = this.sun.shadow
    shadow.map?.dispose()
    shadow.map = null
    shadow.mapSize.setScalar(quality === 'High' ? 2048 : quality === 'Medium' ? 1024 : 512)
    shadow.camera.far = this.near = quality === 'High' ? 310 : quality === 'Medium' ? 230 : 155
    shadow.normalBias = quality === 'High' ? 0.035 : 0.065
    shadow.bias = -0.00014
    shadow.radius = 1.25
  }

  /** Shadows for views from the air: farther than anybody on the street can see, on larger maps to match. */
  reach(metres: number, size: number) {
    const shadow = this.sun.shadow
    if (shadow.mapSize.x !== size) {
      shadow.map?.dispose()
      shadow.map = null
      shadow.mapSize.setScalar(size)
    }
    shadow.camera.far = metres
    shadow.normalBias = Math.max(0.035, metres / size / 4)
  }

  /** Coarser shadows, but farther, for somebody `up` metres above the street. */
  rise(up: number) {
    const { shadow } = this.sun, far = Math.round((this.near + Math.min(900, Math.max(0, up - 12) * 3.2)) / 10) * 10
    if (shadow.camera.far === far) return
    shadow.camera.far = far
    shadow.normalBias = Math.max(this.near > 300 ? 0.035 : 0.065, far / shadow.mapSize.x / 5)
  }

  get name() {
    const { hour } = this
    return hour > 5.6 && hour < 11 ? 'Morning' : hour >= 11 && hour < 14.8 ? 'Noon' : hour >= 14.8 && hour < 17.3 ? 'Golden Hour' : hour >= 17.3 && hour < 18.6 ? 'Sunset' : 'Night'
  }
  /** Time and weather as they are now, at once. */
  pick(name: (typeof times)[number]) {
    this.hour = HOURS[name]
    this.baked.wait = 0
    this.baked.hour = -1
  }
  update(dt: number, eye: Vector3) {
    const { weather, baked } = this
    this.hour = (this.hour + (dt / HOUR) * (1 + 0.7 * this.night) * this.pace) % 24
    weather.update(dt)
    this.sky.position.copy(eye)
    this.shift()
    AIR.value[9] = (AIR.value[9] + dt) % 3600
    // What glass, paint and puddles mirror follows the sky, a picture every now and then.
    if ((baked.wait -= dt) > 0) return
    const later = Math.abs(this.hour - baked.hour)
    if (later < 0.045 && Math.abs(weather.storm - baked.storm) < 0.03 && Math.abs(weather.rain - baked.rain) < 0.1) return
    Object.assign(baked, { hour: this.hour, storm: weather.storm, rain: weather.rain, wait: FRESH })
    const flash = AIR.value[8]
    AIR.value[8] = 0
    this.probe.update(this.renderer, this.surroundings)
    this.generator.fromCubemap(this.cube.texture, this.target)
    AIR.value[8] = flash
  }
  /** Put sun, moon and light where they belong now. */
  private shift() {
    const { weather: { storm, rain, wet, pools, flash, drift }, sun, bounce } = this, air = AIR.value
    sunAt(this.hour, glow)
    const up = glow.y, night = (this.night = 1 - smooth(-0.16, 0.06, up)), high = smooth(0.36, 0.62, up), low = 1 - smooth(0.02, 0.3, up), day = up > -0.03
    light.copy(day ? glow : moon)
    air.set([light.x, light.y, light.z, night, high, storm, wet, rain, flash, air[9], pools, drift, glow.x, glow.y, glow.z, 0])
    sun.position.copy(light)
    if (day) sun.color.copy(sunset).lerp(daylight, high).lerp(ember, low)
    else sun.color.copy(lunar)
    sun.color.lerp(dull, storm * 0.7)
    sun.intensity = (day ? (5.9 - 0.9 * high) * smooth(-0.03, 0.2, up) : 0.59 * smooth(0.6, 1, night)) * (1 - 0.95 * smooth(0.15, 0.9, storm))
    bounce.color.copy(above).lerp(dull, storm)
    bounce.groundColor.copy(below).lerp(puddle, storm)
    bounce.intensity = (0.88 + 0.25 * high - 0.62 * night) * (1 + (0.32 + 0.75 * night) * storm) + flash * 3.2
    this.scene.environmentIntensity = 0.68 + 0.16 * night
  }
}
const glow = new Vector3(), light = new Vector3()
