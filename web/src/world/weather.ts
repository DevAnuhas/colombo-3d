/** Where the sun is and what the weather does, and how every shader hears about it. */
import { ShaderLib, Vector3 } from 'three'

/**
 * One block of numbers for all materials, imported ones included; ATMOSPHERE below names them. It has to stay a typed array:
 * three copies vectors and plain arrays for every material, but passes this on as it is.
 */
export const AIR = { value: new Float32Array(16) }
export const ATMOSPHERE = /* glsl */ `
uniform vec4 uAir[4];
#define SUN_DIR uAir[0].xyz      // the sun, or the moon once that gives the light
#define night uAir[0].w
#define morning uAir[1].x        // the sun is high
#define STORM uAir[1].y          // from a clear sky to one full of clouds
#define WET uAir[1].z
#define RAIN uAir[1].w
#define FLASH uAir[2].x
#define SECONDS uAir[2].y
#define POOLS uAir[2].z          // puddles stay longer than the wet around them
#define DRIFT uAir[2].w          // how far the clouds have come
#define GLOW_DIR uAir[3].xyz     // the sun itself, also below the horizon
#define LAMPS max(night, STORM * 0.62) // people switch their lights on in a storm
`
/** Three's own materials know the block as well. Call it before anything compiles. */
export function installAir() {
  for (const lib of Object.values(ShaderLib)) if ('fogDensity' in lib.uniforms) (lib.uniforms as Record<string, unknown>).uAir = AIR
}

const TILT = -15 * (Math.PI / 180) // of the sun: between a December afternoon and the look of the place
const NORTH = 6.93 * (Math.PI / 180) // Colombo
/** Where the sun is at an hour of the day; x east, y up, z south. */
export function sunAt(hour: number, out = new Vector3()) {
  const h = (hour - 12) * (Math.PI / 12), { sin, cos } = Math
  return out.set(-cos(TILT) * sin(h), sin(NORTH) * sin(TILT) + cos(NORTH) * cos(TILT) * cos(h), sin(NORTH) * cos(TILT) * cos(h) - cos(NORTH) * sin(TILT))
}

export const skies = ['Changing', 'Clear', 'Cloudy', 'Rain'] as const
export type Sky = (typeof skies)[number]
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const towards = (now: number, goal: number, by: number) => now + Math.max(-by, Math.min(by, goal - now))
const between = (a: number, b: number) => a + Math.random() * (b - a)

/** Monsoon weather: it clouds over, pours, and clears up again, and the streets take their time to dry. */
export class Weather {
  /** All from 0 to 1. */
  storm = 0
  rain = 0
  wet = 0
  pools = 0
  flash = 0
  drift = 0
  mode: Sky = 'Changing'
  /** What is on its way, and for how many more seconds. */
  private coming: Exclude<Sky, 'Changing'> = 'Clear'
  private left = between(150, 230)
  private bolt = 6
  private strike = 9
  /** Lightning struck so many metres away. */
  onThunder: (metres: number) => void = () => {}

  /** `now` skips the clouds drawing in. */
  pick(mode: Sky, now = false) {
    this.mode = mode
    if (mode !== 'Changing') this.coming = mode
    else this.left = Math.min(this.left, 60)
    if (!now) return
    this.storm = { Changing: this.storm, Clear: 0, Cloudy: 0.6, Rain: 1 }[mode]
    this.wet = this.pools = this.rain = Number(mode === 'Rain')
  }
  update(dt: number) {
    if (this.mode === 'Changing' && (this.left -= dt) < 0) {
      this.coming = this.coming === 'Clear' ? 'Cloudy' : this.coming === 'Cloudy' && this.wet < 0.1 ? 'Rain' : 'Clear'
      this.left = this.coming === 'Clear' ? between(200, 380) : this.coming === 'Cloudy' ? between(45, 80) : between(110, 190)
    }
    const clouds = { Clear: 0, Cloudy: 0.6, Rain: 1 }[this.coming]
    this.storm = towards(this.storm, clouds, dt / 38)
    this.rain = towards(this.rain, this.coming === 'Rain' ? smooth(0.72, 0.98, this.storm) : 0, dt / 9)
    this.wet = towards(this.wet, this.rain > 0.05 ? 1 : 0, this.rain > 0.05 ? (dt / 16) * this.rain : (dt / 110) * (1 - this.storm * 0.6))
    this.pools = towards(this.pools, this.rain > 0.05 ? 1 : 0, this.rain > 0.05 ? (dt / 40) * this.rain : dt / 210)
    this.drift += dt * (0.0042 + 0.006 * this.storm)
    this.strike += dt
    if (this.rain > 0.7 && (this.bolt -= dt) < 0) {
      this.bolt = between(7, 24)
      this.strike = 0
      this.onThunder(between(250, 2600))
    }
    const t = this.strike // two flickers and an afterglow
    this.flash = t > 1 ? 0 : Math.max(Math.exp(-t * 22), t > 0.13 ? 0.8 * Math.exp(-(t - 0.13) * 9) : 0)
  }
}
export { smooth }
