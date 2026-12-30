/**
 * Materials for the tiles: three's physically based material with its inputs computed in the shader. Tiles carry only
 * shape, paint and a class number; texture comes from the surface library, placed in world metres.
 */
import { Box2, Color, DataTexture, FloatType, LinearFilter, MeshStandardMaterial, NoColorSpace, RepeatWrapping, RGBAFormat, ShaderChunk, Vector2, Vector4, type IUniform, type Material, type WebGLRenderer } from 'three'
import { lookTable } from '../kit/looks'
import { RISE_UNIT } from '../kit/MeshBuilder'
import { OVERHEAD } from '../ride/Collision'
import { Roofs } from './roofs'
import type { Decks } from '../street/flyovers'
import type { Manifest, MeshKind } from '../tiles/format'
import { NOISE, NOISE_MAP } from './atmosphere'
import { FACADE } from './facade.glsl'
import { GROUND } from './ground.glsl'
import { LAYER_DEFINES, type Library } from './textures'
import { createWater } from './water'
import { WETNESS } from './wet.glsl'

const FIELD_STEP = 2 // metres between distance-field samples

const NOTHING = [255, 0, 255, 0] // where no tile is loaded: no wall, no road and no shore nearby
const mod = (a: number, n: number) => ((a % n) + n) % n

/**
 * The distance fields of every loaded tile in one picture: for the shaders, and for wheels finding the kerb. It covers a window
 * that follows the player, and what leaves on one side makes room for what comes in on the other, so a larger city takes no more
 * memory.
 */
export class Fields {
  /** Tiles the window covers from west to east, and from north to south. The picture holds one more, as a tile shares its last samples with the next. */
  private readonly across: number
  private readonly down: number
  /** Samples of the picture. */
  private readonly wide: number
  private readonly deep: number
  private readonly data: Uint8Array<ArrayBuffer>
  readonly texture: DataTexture
  private readonly lifted: Uint8Array
  /** Tile in the north-west corner of the window. */
  private left = 0
  private top = 0
  private readonly step: number
  private readonly x0: number
  private readonly z0: number
  /** For the shaders: offset and scale from world metres to the picture, the window and the whole grid. */
  readonly placement: Vector4
  readonly window = new Vector4()
  readonly extent: Vector4
  private readonly blank: DataTexture
  readonly roofs: Roofs
  /** The flyovers above this ground. */
  decks?: Decks

  /** `reach` is how many metres from the player tiles are loaded at the most. */
  constructor({ samples, tileSize, grid: { x0, z0, nx, nz } }: Manifest, reach = Infinity) {
    const most = Math.ceil(reach / tileSize) * 2 + 1
    this.step = samples - 1
    this.across = Math.min(nx, most)
    this.down = Math.min(nz, most)
    this.wide = this.step * (this.across + 1)
    this.deep = this.step * (this.down + 1)
    this.roofs = new Roofs()
    this.data = new Uint8Array(this.wide * this.deep * 4)
    for (let i = 0; i < this.data.length; i += 4) this.data.set(NOTHING, i)
    this.lifted = new Uint8Array(this.wide * this.deep)
    this.x0 = x0
    this.z0 = z0
    this.placement = new Vector4(x0 - FIELD_STEP / 2, z0 - FIELD_STEP / 2, 1 / (this.wide * FIELD_STEP), 1 / (this.deep * FIELD_STEP))
    this.extent = new Vector4(x0, z0, x0 + nx * tileSize, z0 + nz * tileSize)
    this.frame()
    this.texture = new DataTexture(this.data, this.wide, this.deep, RGBAFormat)
    this.texture.colorSpace = NoColorSpace
    this.texture.magFilter = this.texture.minFilter = LinearFilter
    this.texture.wrapS = this.texture.wrapT = RepeatWrapping
    this.texture.needsUpdate = true
    this.blank = new DataTexture(new Uint8Array(samples * samples * 4).map((_, i) => NOTHING[i % 4]), samples, samples, RGBAFormat)
    this.blank.needsUpdate = true
  }

  private frame() {
    const size = this.step * FIELD_STEP, x = this.x0 + this.left * size, z = this.z0 + this.top * size
    this.window.set(x, z, x + this.across * size, z + this.down * size)
  }

  /** Move the window to be around a tile. True if it had to move: whatever `holds` no longer includes has to go before anything new is written. */
  centre(tx: number, tz: number) {
    const { nx, nz } = { nx: Math.round((this.extent.z - this.x0) / (this.step * FIELD_STEP)), nz: Math.round((this.extent.w - this.z0) / (this.step * FIELD_STEP)) }
    const left = Math.max(0, Math.min(nx - this.across, tx - (this.across >> 1))), top = Math.max(0, Math.min(nz - this.down, tz - (this.down >> 1)))
    if (left === this.left && top === this.top) return false
    this.left = left
    this.top = top
    this.frame()
    return true
  }
  holds(tx: number, tz: number) { return tx >= this.left && tz >= this.top && tx < this.left + this.across && tz < this.top + this.down }

  /** Copy a tile in, on the graphics card as well if there is one. */
  write(tx: number, tz: number, fields: Uint8Array<ArrayBuffer>, rise?: Uint8Array<ArrayBuffer>, renderer?: WebGLRenderer) {
    const { wide, deep, step } = this, n = step + 1, x = mod(tx * step, wide), y = mod(tz * step, deep)
    for (let row = 0; row < n; row++) for (let i = 0; i < n; i++) {
      const from = row * n + i, to = ((y + row) % deep) * wide + ((x + i) % wide)
      for (let k = 0; k < 4; k++) this.data[to * 4 + k] = fields[from * 4 + k]
      this.lifted[to] = rise ? rise[from] : 0
    }
    if (!renderer) return
    const patch = new DataTexture(fields, n, n, RGBAFormat)
    patch.needsUpdate = true
    // At the end of the picture the last samples belong at its start.
    const columns = x + n > wide ? [[0, step, x], [step, n, 0]] : [[0, n, x]], rows = y + n > deep ? [[0, step, y], [step, n, 0]] : [[0, n, y]]
    for (const [i0, i1, u] of columns) for (const [j0, j1, v] of rows) renderer.copyTextureToTexture(patch, this.texture, new Box2(new Vector2(i0, j0), new Vector2(i1, j1)), new Vector2(u, v))
    patch.dispose()
  }
  /** Forget a tile, but not the edges it shares with its neighbours. */
  clear(tx: number, tz: number, renderer?: WebGLRenderer) {
    const { wide, step } = this, x = mod(tx * step, wide) + 1, y = mod(tz * step, this.deep) + 1
    for (let row = 0; row < step - 1; row++) for (let i = 0; i < step - 1; i++) {
      const at = (y + row) * wide + x + i
      this.data.set(NOTHING, at * 4)
      this.lifted[at] = 0
    }
    renderer?.copyTextureToTexture(this.blank, this.texture, new Box2(new Vector2(0, 0), new Vector2(step - 1, step - 1)), new Vector2(x, y))
  }

  /** Where a sample is in the picture, or -1 outside the window. */
  private index(i: number, j: number) {
    const { left, top, across, down, step } = this
    return i < left * step || j < top * step || i > (left + across) * step || j > (top + down) * step ? -1 : (j % this.deep) * this.wide + (i % this.wide)
  }
  private read(i: number, j: number, channel: number) { const at = this.index(i, j); return at < 0 ? NOTHING[channel] : this.data[at * 4 + channel] }
  private lift(i: number, j: number) { const at = this.index(i, j); return at < 0 ? 0 : this.lifted[at] }

  /** The roof under what was as high as `near`, or 0. On a flyover the buildings beside it do not count. */
  private roof(x: number, z: number, near: number) {
    const top = this.roofs.under(x, z, near)
    return top && top > (this.decks?.under(x, z, near) ?? 0) + 2.5 ? top : 0
  }

  /** How far a bridge, or the bank leading up to it, lifts the street here. On a flyover or a roof for what was as high as `near`. */
  rise(x: number, z: number, near = 0) {
    const u = (x - this.x0) / FIELD_STEP, v = (z - this.z0) / FIELD_STEP, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j
    const ground = ((this.lift(i, j) * (1 - f) + this.lift(i + 1, j) * f) * (1 - g) + (this.lift(i, j + 1) * (1 - f) + this.lift(i + 1, j + 1) * f) * g) * RISE_UNIT
    return Math.max(ground, this.decks?.under(x, z, near) ?? 0, this.roof(x, z, near))
  }

  private sample(x: number, z: number, channel: number) {
    const { x: x0, y: z0, z: x1, w: z1 } = this.extent
    return this.read(Math.round((Math.min(x1, Math.max(x0, x)) - x0) / FIELD_STEP), Math.round((Math.min(z1, Math.max(z0, z)) - z0) / FIELD_STEP), channel)
  }
  /** On the water side of the shore. Under a bridge as well. */
  wet(x: number, z: number) { return this.sample(x, z, 2) > 84 }
  /** Within somebody's walls. */
  indoors(x: number, z: number) { return this.sample(x, z, 0) < 4 }

  /** Reject candidate sidewalk spawns inside footprints or the ramp of a flyover, across a shore or in the carriageway. */
  sidewalk(x: number, z: number) {
    const i = Math.round((x - this.x0) / FIELD_STEP), j = Math.round((z - this.z0) / FIELD_STEP)
    if (this.index(i, j) < 0) return false
    return this.read(i, j, 0) > 10 && (this.read(i, j, 2) < 80 || this.rise(x, z) > 0.2) && this.height(x, z) > 0.08 && (this.decks?.at(x, z) ?? OVERHEAD) >= OVERHEAD
  }

  /** Height above the street: the pavement stands 12 cm above the carriageway, with the kerb rounded off for the wheels. */
  height(x: number, z: number, near = 0) {
    if (this.decks?.under(x, z, near) !== undefined || this.roof(x, z, near)) return 0
    const u = (x - this.x0) / FIELD_STEP, v = (z - this.z0) / FIELD_STEP, i = Math.floor(u), j = Math.floor(v)
    if (this.index(i, j) < 0 || this.index(i + 1, j + 1) < 0) return 0
    const f = u - i, g = v - j
    const road = ((this.read(i, j, 1) * (1 - f) + this.read(i + 1, j, 1) * f) * (1 - g) + (this.read(i, j + 1, 1) * (1 - f) + this.read(i + 1, j + 1, 1) * f) * g) / 20 - 4
    return 0.12 * Math.min(1, Math.max(0, 0.5 - road * 2))
  }
}

/** The fields in a shader. */
export const FIELDS = /* glsl */ `
uniform sampler2D tFields;
uniform vec4 uFields;
uniform vec4 uWindow;
uniform vec4 uExtent;
/** Metres outside the tile grid; zero or less inside it. */
float outside(vec2 p) { vec2 d = max(uExtent.xy - p, p - uExtent.zw); return max(d.x, d.y); }
vec4 fieldsAt(vec2 p) {
  if (outside(p) > 0.0) return vec4(1.0, 0.0, 0.0, 0.0);
  vec2 d = max(uWindow.xy - p, p - uWindow.zw);
  return max(d.x, d.y) > 0.0 ? vec4(1.0, 0.0, 1.0, 0.0) : texture2D(tFields, (p - uFields.xy) * uFields.zw);
}
`

const VERTEX_PARS = /* glsl */ `
attribute vec4 tint;
varying vec3 vWorld;
varying float vClass;
#ifdef FACADE
attribute vec4 posTop;
attribute vec4 nrmSeed;
attribute vec4 along;
varying vec3 vNormalW;
varying vec3 vTint;
varying vec4 vWall;  // metres along, metres up or wall length, building top, seed
varying vec2 vTrait; // facades: ground and upper storey height in mm; signs: number
#endif
`
const VERTEX_MAIN = /* glsl */ `
vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vClass = tint.a * 255.0;
#ifdef FACADE
vNormalW = normal;
vTint = pow(tint.rgb, vec3(2.2));
vWall = vec4(along.xy * 0.02, posTop.w * modelMatrix[0][0], nrmSeed.w * 127.0);
vTrait = along.zw;
#endif
`
const FRAGMENT_PARS = /* glsl */ `
precision highp sampler2DArray;
varying vec3 vWorld;
varying float vClass;
#ifdef FACADE
varying vec3 vNormalW;
varying vec3 vTint;
varying vec4 vWall;
varying vec2 vTrait;
#endif
uniform sampler2DArray tAlbedo;
uniform sampler2DArray tNormal;
uniform sampler2D tSigns;
${FIELDS}
${LAYER_DEFINES}
${NOISE}
vec3 gAlbedo = vec3(0.5), gNormal = vec3(0.0, 1.0, 0.0), gGlow = vec3(0.0);
float gRough = 0.9, gMetal = 0.0, gAO = 1.0, gSun = 1.0, gSpec = 0.6;
struct Tex { vec3 c; float h; vec3 n; float r; float ao; };
Tex tex(float layer, vec2 uv) {
  vec4 a = texture(tAlbedo, vec3(uv, layer)), b = texture(tNormal, vec3(uv, layer));
  return Tex(a.rgb, a.a, vec3(b.xy * 2.0 - 1.0, 0.0), b.z, b.w);
}
// 1 inside [lo, hi], antialiased over w.
float band(float v, float lo, float hi, float w) { return smoothstep(lo - w, lo + w, v) * (1.0 - smoothstep(hi - w, hi + w, v)); }
`

/** Direct sunlight times gSun, the shade that shaders work out for themselves. */
const LIGHTS = ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= [^;]*getSunShadow[^;]*;/, '$&\n\t\tdirectLight.color *= gSun;')

function surfaceMaterial(body: string, facade: boolean, uniforms: Record<string, IUniform>) {
  const material = new MeshStandardMaterial()
  if (facade) material.defines = { ...material.defines, FACADE: '' }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <beginnormal_vertex>', facade ? '#include <beginnormal_vertex>' : 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_MAIN}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${FRAGMENT_PARS}\n${WETNESS}\n${body}`)
      .replace('#include <color_fragment>', 'surface();\ndiffuseColor.rgb = max(gAlbedo, vec3(0.0));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gNormal, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gGlow;')
      .replace('#include <lights_fragment_begin>', LIGHTS)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gAO;\nreflectedLight.indirectSpecular *= gAO * gSpec;')
  }
  material.customProgramCacheKey = () => (facade ? 'facade' : 'ground')
  return material
}

/** The facades in kit/looks.ts as a texture: one row each. */
function lookTexture() {
  const rows = lookTable(), data = new Float32Array(rows.length * 20), color = new Color()
  rows.forEach((l, i) => data.set([
    ...color.set(l.glass).toArray(), l.bay, ...color.set(l.frame).toArray(), 0, l.side, l.sill, l.head, l.depth, l.across, l.up, l.bar, l.mirror, l.vary, l.lit, l.lamps, l.pattern,
  ], i * 20))
  const texture = new DataTexture(data, 5, rows.length, RGBAFormat, FloatType)
  texture.needsUpdate = true
  return texture
}

export function createMaterials(library: Library, fields: Fields) {
  if (LIGHTS === ShaderChunk.lights_fragment_begin) throw new Error('three changed its light loop: gSun is not applied')
  const places = { tFields: { value: fields.texture }, uFields: { value: fields.placement }, uWindow: { value: fields.window }, uExtent: { value: fields.extent } }
  const water = createWater(places, FIELDS), { tMirror, uProject, uMirror } = water.material.uniforms
  const uniforms = {
    tMirror, uProject, uMirror,
    tAlbedo: { value: library.albedo }, tNormal: { value: library.normal }, tSigns: { value: library.signs },
    ...places, tNoise: NOISE_MAP, tLooks: { value: lookTexture() },
  }
  const kit = surfaceMaterial(FACADE, true, uniforms), ground = surfaceMaterial(GROUND, false, uniforms), marks = surfaceMaterial(GROUND, false, uniforms)
  // Paint sits 2 cm above the asphalt; the offset keeps it stable when that is less than a depth step.
  Object.assign(marks, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })
  return { tiles: { buildings: kit, relief: kit, ground, marks, water: water.material } satisfies Record<MeshKind, Material>, water }
}
