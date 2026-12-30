import { ACESFilmicToneMapping, HalfFloatType, MeshDepthMaterial, Quaternion, Vector2, Vector3, WebGLRenderTarget, type InstancedMesh, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { thrift } from '../quality'
import { mobile, type Lighting, type Quality } from './Lighting'

export const levels = ['High', 'Medium', 'Low'] as const
const caps = { High: 1.5, Medium: 1.25, Low: 0.9 }

/** As a film would be: a little more colour, cooler shadows under warm lights, and corners that fall off. */
const GRADE = /* glsl */ `
  float light = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor.rgb = mix(vec3(light), gl_FragColor.rgb, 1.09);
  gl_FragColor.rgb *= mix(vec3(0.95, 0.99, 1.07), vec3(1.025, 1.0, 0.965), smoothstep(0.02, 0.45, light));
  gl_FragColor.rgb = max(gl_FragColor.rgb, vec3(0.0)) * (1.0 - 0.26 * smoothstep(0.35, 0.85, length(vUv - 0.5)));`

/** For the shadows of instanced meshes, without and with a colour for each. */
const depths = [new MeshDepthMaterial(), new MeshDepthMaterial()]

/** Single HDR scene pass. Only highlights above the emissive threshold bleed into nearby pixels. */
export class Graphics {
  private readonly composer: EffectComposer
  private readonly bloom = new UnrealBloomPass(new Vector2(256, 256), 0.2, 0.38, 1.55)
  quality: Quality = mobile ? 'Medium' : 'High'
  ratio = 1
  fps = 0
  /** Milliseconds the page itself took for the frames since the last look, without waiting for the graphics card. */
  busy = 0
  /** Where the camera was when shadows were last drawn. */
  private readonly shade = { at: new Vector3(Infinity), turn: new Quaternion(), age: 9 }
  private elapsed = 0
  private frames = 0
  private slow = 0
  private frame = 0
  /** Glow is left out and the mirror is drawn less often, for a device that cannot keep up otherwise. */
  private skipped = false
  private pinned = false

  constructor(
    private renderer: WebGLRenderer,
    private scene: Scene,
    private camera: PerspectiveCamera,
    private light: Lighting,
  ) {
    renderer.toneMapping = ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    this.composer = new EffectComposer(renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType }))
    this.composer.addPass(new RenderPass(scene, camera))
    this.composer.addPass(this.bloom)
    const output = new OutputPass(), { material } = output, curve = '#ifdef SRGB_TRANSFER'
    if (!material.fragmentShader.includes(curve)) throw new Error('three changed its output pass: the picture is not graded')
    material.fragmentShader = material.fragmentShader.replace(curve, `${GRADE}\n${curve}`)
    this.composer.addPass(output)
    this.apply()
  }
  /**
   * Build every shader the game has, seen so far or not, without holding up the page. One that is built when it first comes
   * into view stops the game for as long as that takes, on some devices for seconds.
   */
  async warm() {
    const { renderer, scene, camera } = this
    // Meshes that share the material of the shadow pass but not its shader would make three look for the right one at every switch.
    scene.traverse((o) => {
      const mesh = o as InstancedMesh
      if (mesh.isInstancedMesh && mesh.castShadow && !mesh.customDepthMaterial) mesh.customDepthMaterial = depths[mesh.instanceColor ? 1 : 0]
    })
    renderer.setRenderTarget(this.composer.renderTarget1) // a shader for the screen itself would be a different one
    const built = renderer.compileAsync(scene, camera)
    renderer.setRenderTarget(null)
    await built
  }
  pick(quality: Quality) {
    this.quality = quality
    this.apply()
  }
  /** Hold High at one sharpness whatever the frame rate, and draw the mirror afresh for every frame. */
  pin(ratio: number) {
    this.quality = 'High'
    this.apply()
    this.pinned = true
    this.ratio = ratio
    this.resize()
  }
  private apply() {
    this.ratio = Math.min(devicePixelRatio, caps[this.quality])
    this.slow = thrift.level = 0
    this.skipped = false
    this.shade.age = 9
    this.light.quality(this.quality)
    this.resize()
  }
  resize() {
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement
    this.renderer.setPixelRatio(this.ratio)
    this.renderer.setSize(w, h, false)
    for (const target of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      const samples = this.quality === 'Medium' ? 0 : 2
      if (target.samples !== samples) {
        target.dispose()
        target.samples = samples
      }
    }
    this.composer.setSize(Math.round(w * this.ratio), Math.round(h * this.ratio))
    const scale = this.quality === 'High' ? 0.68 : 0.42
    this.bloom.setSize(Math.round(w * this.ratio * scale), Math.round(h * this.ratio * scale))
  }
  draw(dt: number, ready: boolean, reflect: () => void) {
    this.adapt(dt, ready) // first, as another size clears the picture
    // Always through the same passes: drawing straight to the screen takes other shaders, and building those would freeze the very devices this is for.
    const cheap = this.quality === 'Low' || this.skipped
    this.bloom.enabled = !cheap
    if (this.pinned || this.frame++ % (cheap ? 4 : this.quality === 'High' ? 2 : 3) === 0) reflect()
    this.shadows() // after the mirror, which has to do without fresh ones
    this.bloom.threshold = 1.75 - this.light.night * 0.92
    this.composer.render(dt)
  }
  /**
   * Shadows take a second look at half the city. Below High they are drawn for every other frame while the view hardly changes;
   * they stay where they are in the world, so only those of moving things are a frame late.
   */
  private shadows() {
    const { renderer: { shadowMap }, camera, shade } = this, turned = Math.abs(shade.turn.dot(camera.quaternion)) < 0.99995
    shadowMap.autoUpdate = false
    shadowMap.needsUpdate = this.pinned || (this.quality === 'High' && !thrift.level) || ++shade.age > 1 || turned || shade.at.distanceToSquared(camera.position) > 0.8
    if (!shadowMap.needsUpdate) return
    shade.age = 0
    shade.at.copy(camera.position)
    shade.turn.copy(camera.quaternion)
  }
  /**
   * Measure the frame rate, and ask for less if it stays low: of the graphics card (fewer pixels, then no glow) or, if the page
   * itself takes up the time, of the game (`thrift`).
   */
  private adapt(dt: number, ready: boolean) {
    if (document.hidden || !ready || this.pinned) {
      this.elapsed = this.frames = this.busy = 0
      return
    }
    this.frames++
    if ((this.elapsed += dt) < 1.25) return
    this.fps = Math.round((this.frames / this.elapsed) * 10) / 10
    const works = this.busy / 1000 / this.elapsed > 0.7
    this.elapsed = this.frames = this.busy = 0
    this.slow = this.fps < (mobile ? 28 : 49) ? this.slow + 1 : 0 // some phones save power by showing no more than 30
    if (this.slow < 2) return
    this.slow = 0
    const floor = mobile ? 0.72 : 0.75
    if (works && thrift.level < 2) thrift.level++
    else if (this.ratio > floor) {
      this.ratio = Math.max(floor, this.ratio - 0.2)
      this.resize()
    } else if (!this.skipped) this.skipped = true
    else thrift.level = Math.min(2, thrift.level + 1)
  }
}
