/** Atmosphere shared by the HDR sky, water and all fogged meshes. Colours are scene-linear. */
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGFormat, ShaderChunk } from 'three'
import { ATMOSPHERE, installAir } from './weather'

/** Noise baked once instead of hashed dozens of times per pixel: red is smooth value noise, green four octaves of it. */
function bakeNoise() {
  const n = 512, data = new Uint16Array(n * n * 2)
  const octave = (cells: number, salt: number) => {
    const lattice = Float32Array.from({ length: cells * cells }, (_, i) => { const v = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453; return v - Math.floor(v) })
    return (x: number, y: number) => {
      const u = (x / n) * cells, v = (y / n) * cells, i = Math.floor(u), j = Math.floor(v), i1 = (i + 1) % cells, j1 = (j + 1) % cells
      let f = u - i, g = v - j
      f *= f * (3 - 2 * f)
      g *= g * (3 - 2 * g)
      const a = lattice[j * cells + i], b = lattice[j * cells + i1], c = lattice[j1 * cells + i], d = lattice[j1 * cells + i1]
      return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g
    }
  }
  const single = octave(128, 1), octaves = [octave(32, 2), octave(64, 3), octave(128, 4), octave(256, 5)], weights = [0.5, 0.27, 0.15, 0.08]
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    data[(y * n + x) * 2] = DataUtils.toHalfFloat(single(x, y))
    data[(y * n + x) * 2 + 1] = DataUtils.toHalfFloat(octaves.reduce((s, o, k) => s + o(x, y) * weights[k], 0))
  }
  const t = new DataTexture(data, n, n, RGFormat, HalfFloatType)
  t.wrapS = t.wrapT = RepeatWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
/** Every material that includes NOISE needs this uniform as `tNoise`. */
export const NOISE_MAP = { value: bakeNoise() }

/** Value noise with features one unit across, used by sky, water and surfaces. */
export const NOISE = /* glsl */ `
uniform sampler2D tNoise;
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { return texture2D(tNoise, p / 128.0).r; }
float fbm(vec2 p) { return texture2D(tNoise, p / 32.0).g; }
`

export const SKY = /* glsl */ `
${ATMOSPHERE}
/** What the sky under a closed blanket of clouds looks like. */
#define GREY mix(mix(vec3(0.40, 0.42, 0.46), vec3(0.50, 0.56, 0.62), morning), vec3(0.062, 0.058, 0.066), night)
/** Haze colour towards a horizontal direction: peach under the sun, pale blue opposite. */
vec3 hazeColor(vec3 d) {
  float s = dot(normalize(d.xz + 1e-5), normalize(GLOW_DIR.xz + 1e-5)) * 0.5 + 0.5, low = 1.0 - smoothstep(0.0, 0.30, GLOW_DIR.y);
  vec3 warm = mix(mix(vec3(0.58, 0.42, 0.48), vec3(0.50, 0.30, 0.47), low), mix(vec3(1.52, 0.63, 0.26), vec3(1.62, 0.44, 0.17), low), s * (0.22 + 0.78 * s * s));
  vec3 c = mix(mix(warm, vec3(0.54, 0.72, 0.92) + 0.3 * s, morning), vec3(0.038, 0.052, 0.105) + vec3(0.055, 0.019, 0.004) * s, night);
  return mix(c, GREY * (0.92 + 0.16 * s) * (1.0 - 0.30 * RAIN), STORM * 0.88) + vec3(0.42, 0.46, 0.62) * FLASH;
}
/** Clear sky without clouds or the sun's disc. */
vec3 skyColor(vec3 d) {
  float up = max(d.y, 0.0), g = max(dot(d, GLOW_DIR), 0.0), m = max(dot(d, SUN_DIR), 0.0);
  vec3 c = mix(vec3(0.30, 0.45, 0.70), vec3(0.075, 0.18, 0.44), smoothstep(0.05, 0.85, up));
  c = mix(c, vec3(0.002, 0.006, 0.027), night);
  c = mix(c, GREY * mix(0.95, 0.66, smoothstep(0.0, 0.7, up)) * (1.0 - 0.3 * RAIN) + vec3(0.42, 0.46, 0.62) * FLASH, STORM * 0.92);
  c = mix(hazeColor(d), c, 1.0 - exp(-up * 5.0));
  float open_ = 1.0 - 0.96 * STORM;
  return c + open_ * ((1.0 - night) * vec3(1.0, 0.64, 0.32) * (0.22 * pow(g, 5.0) + 0.5 * pow(g, 40.0)) + night * vec3(0.024, 0.049, 0.12) * (0.22 * pow(m, 5.0) + 0.5 * pow(m, 40.0)));
}
`

/**
 * Haze thickens with distance and thins with height, so tower tops stay clearer than the streets below them. It lies low:
 * an eye far above the rooftops looks down through less of it.
 */
const HAZE = /* glsl */ `
float hazeAmount(float dist, float height) {
  float thin = mix(1.0, 0.62, smoothstep(0.0, 320.0, height)) * mix(1.0, 0.3, smoothstep(60.0, 500.0, cameraPosition.y));
  return 1.0 - exp(-pow(dist * 0.00046 * thin * (1.0 + 0.55 * STORM + 2.3 * RAIN), 1.45 - 0.25 * RAIN));
}
`

/**
 * Make three's fog follow the sky. The mix moves in front of tone mapping, so distant buildings and the sky
 * behind them go through the same curve and meet without a seam.
 */
export function installHaze() {
  installAir()
  ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogRay;\n#endif'
  ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogRay = mvPosition.xyz * mat3(viewMatrix);\n#endif'
  ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vFogRay;\n${SKY}${HAZE}\n#endif`
  ShaderChunk.fog_fragment = ''
  // A window that mirrors the sun can come out thousands of times brighter than white, and bloom would spread that one pixel
  // over half the screen. Nothing needs to outshine the sun's own disc.
  ShaderChunk.opaque_fragment += '\ngl_FragColor.rgb = min(gl_FragColor.rgb, vec3(16.0));\n'
  ShaderChunk.opaque_fragment += /* glsl */ `
#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor(vFogRay), hazeAmount(length(vFogRay), cameraPosition.y + vFogRay.y));
#endif
`
}
export const HAZE_GLSL = SKY + HAZE
