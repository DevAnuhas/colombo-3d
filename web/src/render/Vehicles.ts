import {
  BoxGeometry, CanvasTexture, CircleGeometry, Color, DoubleSide, DynamicDrawUsage, FrontSide, Frustum, InstancedBufferAttribute, InstancedMesh, LinearSRGBColorSpace, Matrix4, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, Sphere, SRGBColorSpace, Vector2, Vector3,
  type BufferGeometry, type PerspectiveCamera, type Scene, type Texture,
} from 'three'
import { bike, handling, type Car, type Ground, type Kind, type Spec } from '../game/Handling'
import { contactShade } from '../world/model'
import { MIRRORED } from '../world/water'
import { DISCS } from './helicopter'
import { boards, busOf, LIVERIES } from '../street/buses'
import type { Line } from '../street/scene'
import type { Garage, Part, VehicleModel } from './models'
import type { Seat } from './People'

const LEAN = 1.6 // metres above its skids, where a helicopter tips over
const NEAR = 46 // metres from the camera; beyond, one coarse mesh with dark windows does
const MOST = 72 // of a kind at once
const parts: Part[] = ['body', 'glass', 'wheel', 'steer', 'far']

/**
 * The atlas holds the colour, and next to it (R) how much of the owner's paint shows, (G) roughness and (B) metal. Vertices carry
 * ambient occlusion and what kind of lamp they are, over 8. `state` is how hard this one brakes and which strobe is lit, or BURNT.
 * `dent` is how far the front, back, left and right are pushed in; `extent` half the length and half the width.
 */
function paintwork(skin: MeshStandardMaterial, glass: boolean, extent: Vector2, boards?: Boards) {
  const { map, roughnessMap, normalMap } = skin
  const material = new MeshStandardMaterial({ map, roughnessMap, normalMap, side: glass ? FrontSide : DoubleSide, transparent: glass, depthWrite: !glass, envMapIntensity: glass ? 1.5 : 1 })
  for (const texture of [map, roughnessMap, normalMap]) if (texture) texture.anisotropy = 4
  material.onBeforeCompile = (shader) => {
    shader.uniforms.extent = { value: extent }
    if (boards) Object.assign(shader.uniforms, { tBoards: { value: boards.texture }, uRows: { value: boards.rows }, uLiveries: { value: boards.liveries } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 extent;\nattribute vec2 _finish;\nattribute vec2 state;\nattribute vec4 dent;\nvarying vec2 vFinish;\nvarying vec2 vState;')
      .replace('#include <beginnormal_vertex>', /* glsl */ `#include <beginnormal_vertex>
        vec4 bent = dent * vec4(smoothstep(0.3, 1.0, -position.z / extent.x), smoothstep(0.3, 1.0, position.z / extent.x), smoothstep(0.3, 1.0, -position.x / extent.y), smoothstep(0.3, 1.0, position.x / extent.y));
        vec3 crease = vec3(sin(position.y * 13.0 + position.z * 9.0), sin(position.x * 11.0 + position.z * 7.0), sin(position.x * 9.0 + position.y * 15.0));
        objectNormal = normalize(objectNormal + crease * 0.8 * min(1.0, dot(bent, vec4(1.0))));`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vFinish = _finish; vState = state;
        float crumple = 0.62 + 0.38 * crease.y * crease.z;
        transformed.z += (bent.x - bent.y) * crumple * min(0.62, extent.x * 0.3);
        transformed.x += (bent.z - bent.w) * crumple * min(0.3, extent.y * 0.36);
        transformed.y += (bent.x + bent.y) * 0.16 * (crease.x * 0.5 + 0.2) * smoothstep(0.3, 0.7, position.y);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;\nvarying vec2 vState;')
      .replace('#include <color_fragment>', /* glsl */ `
        vec4 orm = texture2D(roughnessMap, vRoughnessMapUv);
        #ifdef USE_COLOR
          diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, orm.r);
        #endif
        if (vState.y > 8.5) { diffuseColor.rgb = mix(vec3(0.012), diffuseColor.rgb, 0.05); orm = vec4(0.0, 0.95, 0.0, 1.0); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(orm.g, min(orm.g, 0.15), orm.r);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = orm.b;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        int lamp = int(vFinish.y * 8.0 + 0.5);
        vec3 lens = diffuseColor.rgb;
        if (lamp == 1) totalEmissiveRadiance += (0.12 + lens) * vec3(1.0, 0.86, 0.62) * (0.18 + LAMPS * 7.0);
        if (lamp == 2) totalEmissiveRadiance += (0.05 + lens) * vec3(1.0, 0.12, 0.08) * (0.25 + 2.2 * LAMPS + 9.0 * vState.x);
        if (lamp == 3) totalEmissiveRadiance += lens * (0.12 + night * 0.5);
        if (lamp >= 4) totalEmissiveRadiance += lens * (int(vState.y + 0.5) == lamp ? 16.0 : 0.1);
        totalEmissiveRadiance += lens * (0.115 * night);
        if (vState.y > 8.5) totalEmissiveRadiance = vec3(0.0);`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vFinish.x;\nreflectedLight.indirectSpecular *= vFinish.x * vFinish.x;\nreflectedLight.directSpecular *= smoothstep(0.1, 0.5, vFinish.x);')
    if (glass) shader.fragmentShader = shader.fragmentShader
      // Reflections stay as strong as they are, however clear the pane.
      .replace('#include <opaque_fragment>', 'float shine = dot(totalSpecular, vec3(0.333));\ndiffuseColor.a = clamp(0.24 + shine, 0.0, 1.0);\noutgoingLight = (totalDiffuse * 0.24 + totalSpecular) / diffuseColor.a;\n#include <opaque_fragment>')
    if (boards) shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D tBoards;\nuniform float uRows;\nuniform vec3 uLiveries[${LIVERIES.length * 2}];`)
      .replace('vec4 orm = texture2D(roughnessMap, vRoughnessMapUv);', `vec4 orm = texture2D(roughnessMap, vRoughnessMapUv);\n${LIVERY}`)
      .replace('diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, orm.r);', '') // its colour is a number
  }
  material.customProgramCacheKey = () => `paintwork${glass ? '-glass' : ''}${boards ? '-bus' : ''}`
  return material
}

/** Places in the atlas of the bus, as pipeline/models/bus.py lays it out: the board, the badge on the side, the name of the depot, and the cells of the body colour and the stripe. */
const LIVERY = /* glsl */ `
        vec2 cell = vMapUv * 1024.0;
        int line = int(vColor.r + 0.5), livery = int(vColor.g + 0.5);
        if (line < 255 && cell.x > 512.0 && cell.y > 938.0) diffuseColor.rgb = texture2D(tBoards, vec2((cell.x - 512.0) / 512.0, 1.0 - (float(line) + clamp((cell.y - 938.0) / 86.0, 0.02, 0.98)) / uRows)).rgb;
        if (livery > 0 && cell.x > 512.0) {
          vec3 body = uLiveries[livery * 2], stripe = uLiveries[livery * 2 + 1];
          if (cell.y > 768.0 && cell.y < 938.0 && cell.x < 768.0) { diffuseColor.rgb = body; orm.g = 0.28; }
          else if (cell.y > 874.0 && cell.y < 938.0) diffuseColor.rgb = vec3(0.86);
          else if (cell.y > 660.0 && cell.y < 668.0 && cell.x > 552.0 && cell.x < 568.0) diffuseColor.rgb = cell.x < 560.0 ? body : stripe;
        }`
interface Boards { texture: Texture; rows: number; liveries: Color[] }
const BURNT = 9
export type Dents = [front: number, back: number, left: number, right: number]
const whole: Dents = [0, 0, 0, 0]
/** What a crash or a siren adds to a vehicle. */
export interface State { flashing?: boolean; dents?: Dents; burnt?: boolean }

class Batch {
  readonly meshes = {} as Partial<Record<Part, InstancedMesh>>
  private readonly states = {} as Partial<Record<Part, InstancedBufferAttribute>>
  private readonly dents = {} as Partial<Record<Part, InstancedBufferAttribute>>
  constructor(scene: Scene, readonly model: VehicleModel, { span, radius }: Spec, boards?: Boards) {
    const extent = new Vector2(span + radius, radius), solid = paintwork(model.skin, false, extent, boards), clear = paintwork(model.skin, true, extent)
    for (const part of parts) {
      const geometry: BufferGeometry | undefined = model.parts[part]
      if (!geometry) continue
      const room = MOST * (part === 'wheel' ? model.hubs.length : 1)
      const mesh = new InstancedMesh(geometry, part === 'glass' ? clear : solid, room)
      const state = new InstancedBufferAttribute(new Float32Array(room * 2), 2), dent = new InstancedBufferAttribute(new Float32Array(room * 4), 4)
      geometry.setAttribute('state', state)
      geometry.setAttribute('dent', dent)
      for (const attribute of [mesh.instanceMatrix, state, dent]) attribute.setUsage(DynamicDrawUsage)
      mesh.setColorAt(0, white)
      mesh.frustumCulled = false
      mesh.castShadow = part !== 'glass'
      mesh.receiveShadow = part !== 'glass'
      mesh.count = 0
      mesh.layers.enable(MIRRORED)
      scene.add(mesh)
      this.meshes[part] = mesh
      this.states[part] = state
      this.dents[part] = dent
    }
  }
  put(part: Part, matrix: Matrix4, color: Color, brake: number, strobe: number, dents: Dents = whole) {
    const mesh = this.meshes[part]
    if (!mesh || mesh.count === mesh.instanceMatrix.count) return
    mesh.setMatrixAt(mesh.count, matrix)
    mesh.setColorAt(mesh.count, color)
    this.dents[part]!.setXYZW(mesh.count, ...dents)
    this.states[part]!.setXY(mesh.count++, brake, strobe)
  }
  begin() {
    for (const part of parts) if (this.meshes[part]) this.meshes[part].count = 0
  }
  finish() {
    for (const part of parts) {
      const mesh = this.meshes[part]
      if (!mesh) continue
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = this.states[part]!.needsUpdate = this.dents[part]!.needsUpdate = true
    }
  }
}

interface Pose { travel: number; steer: number; pitch: number; lean: number; speed: number; body: Matrix4; level: number; seen: boolean }
const white = new Color('#ffffff'), beacons = [[new Color('#3a0705'), new Color('#ff2114').multiplyScalar(9)], [new Color('#050d3a'), new Color('#1f45ff').multiplyScalar(11)]]
const power = new Color(), chassis = new Matrix4(), body = new Matrix4(), fork = new Matrix4(), wheel = new Matrix4(), turn = new Matrix4(), size = new Vector3()
const place = new Matrix4(), pivot = new Vector3(), spot = new Vector3()
const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n))
/** These steer with bars that carry the front wheel along. */
const barred = (kind: Kind) => kind === 'tuktuk' || bike(kind)

/** What is left to see of blades that turn too fast. */
function blur() {
  const mesh = new InstancedMesh(new CircleGeometry(1, 48).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: 'varying vec2 vAt; varying float vPower; void main() { vAt = position.xz; vPower = instanceColor.r; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vAt;
      varying float vPower;
      void main() {
        float r = length(vAt), a = atan(vAt.y, vAt.x);
        float sweep = 0.75 + 0.25 * sin(a * 4.0), rim = smoothstep(0.93, 0.95, r) * (1.0 - smoothstep(0.985, 1.0, r));
        gl_FragColor = vec4(mix(vec3(0.05, 0.055, 0.065), vec3(0.8, 0.6, 0.12), rim), (smoothstep(0.04, 0.12, r) * (1.0 - smoothstep(0.985, 1.0, r)) * 0.17 * sweep + rim * 0.12) * vPower);
      }`,
  }), 24)
  mesh.frustumCulled = false
  mesh.setColorAt(0, white)
  return mesh
}

/** Draws every vehicle there is: traffic, parked, patrols and the player's. */
export class Vehicles {
  private readonly batches: Record<Kind, Batch>
  private readonly poses = new Map<number, Pose>()
  private readonly colors = new Map<string, Color>()
  private readonly shade: InstancedMesh
  /** Red and blue on the roof of police cars. */
  private readonly lights = new InstancedMesh(new BoxGeometry(0.44, 0.1, 0.24), new MeshBasicMaterial(), 24)
  private readonly discs = blur()
  private readonly frustum = new Frustum()
  private readonly sphere = new Sphere()
  private camera!: PerspectiveCamera
  constructor(scene: Scene, private ground: Ground, garage: Garage, lines: Line[] = []) {
    const texture = new CanvasTexture(document.createElement('canvas')), board: Boards = { texture, rows: Math.max(1, lines.length), liveries: LIVERIES.flat().map((c) => new Color(c)) }
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 8
    void boards(lines).then(({ canvas }) => { texture.dispose(); texture.image = canvas; texture.needsUpdate = true })
    this.batches = Object.fromEntries(Object.entries(garage).map(([kind, model]) => [kind, new Batch(scene, model, handling[kind as Kind], kind === 'ctb-bus' ? board : undefined)])) as Record<Kind, Batch>
    const patch = contactShade()
    this.shade = new InstancedMesh(patch.geometry, patch.material, 128)
    this.shade.frustumCulled = false
    this.lights.setColorAt(0, white)
    this.lights.frustumCulled = false
    scene.add(this.shade, this.lights, this.discs)
  }

  begin(camera: PerspectiveCamera) {
    this.camera = camera
    this.frustum.setFromProjectionMatrix(turn.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const batch of Object.values(this.batches)) batch.begin()
    this.shade.count = this.lights.count = this.discs.count = 0
    for (const pose of this.poses.values()) pose.seen = false
  }

  /** `id` tells vehicles apart from frame to frame. */
  draw(id: number, car: Car, dt: number, state: State = {}) {
    if (car.air) return this.fly(id, car, car.air, state)
    const { flashing = false, dents, burnt } = state
    const { kind, x, y, z } = car, spec = handling[kind], batch = this.batches[kind], { model } = batch, { ground, camera } = this
    let pose = this.poses.get(id)
    if (!pose) this.poses.set(id, (pose = { travel: 0, steer: car.steer, pitch: 0, lean: 0, speed: car.speed, body: new Matrix4(), level: 0, seen: true }))
    pose.seen = true

    const away = Math.hypot(x - camera.position.x, z - camera.position.z), reach = spec.span + spec.radius
    this.sphere.center.set(x, ground.rise(x, z, y) + 1, z)
    this.sphere.radius = reach + 0.6
    const visible = this.frustum.intersectsSphere(this.sphere)
    pose.level = visible ? (away < NEAR ? 2 : 1) : away < 60 ? 1 : 0 // out of sight, but its shadow may not be
    if (!pose.level) return

    const dx = Math.sin(car.heading), dz = -Math.cos(car.heading), d = spec.base / 2
    const height = (f: number) => ground.rise(x + f * dx, z + f * dz, y) + ground.height(x + f * dx, z + f * dz, y)
    const a = height(d), b = height(-d), ease = Math.min(1, dt * 8), leans = bike(kind)
    const push = (car.speed - pose.speed) / Math.max(dt, 0.01), pull = (car.speed * car.speed * Math.tan(car.steer)) / spec.base
    pose.steer += (car.steer - pose.steer) * Math.min(1, dt * 14)
    pose.pitch += (clamp(push * 0.004, 0.09 / spec.base) - pose.pitch) * ease
    pose.lean += (clamp(pull * (leans ? -0.039 : 0.01), leans ? 0.43 : 0.085) - pose.lean) * ease
    pose.speed = car.speed
    pose.travel = (pose.travel + dt * car.speed) % (model.r * 2 * Math.PI)

    chassis.makeRotationY(-car.heading).multiply(turn.makeRotationX(Math.atan2(a - b, spec.base))).setPosition(x, (a + b) / 2, z)
    turn.copy(chassis).scale(size.set(spec.radius * 1.42, 1, reach * 1.16))
    turn.elements[13] += 0.022
    this.shade.setMatrixAt(this.shade.count++, turn)
    if (leans) chassis.multiply(turn.makeRotationZ(pose.lean))
    body.copy(chassis).multiply(turn.makeRotationX(pose.pitch))
    if (!leans) body.multiply(turn.makeRotationZ(pose.lean))
    pose.body.copy(body)

    let color = this.colors.get(car.color)
    if (!color) {
      this.colors.set(car.color, (color = new Color(car.color)))
      if (kind === 'ctb-bus') { const { line, livery } = busOf(car.color); color.setRGB(line, livery, 1, LinearSRGBColorSpace) } // numbers, not a paint
    }
    const beat = Math.floor(performance.now() / 125) % 2, brake = car.braking ? 1 : 0, strobe = burnt ? BURNT : flashing ? 4 + beat : 0
    if (kind !== 'police' && flashing && this.lights.count < 23) for (const side of [0, 1]) {
      this.lights.setMatrixAt(this.lights.count, turn.makeTranslation(side ? 0.23 : -0.23, spec.tall + 0.03, 0.15).premultiply(body))
      this.lights.setColorAt(this.lights.count++, beacons[side][side === beat ? 1 : 0])
    }
    if (pose.level === 1) return batch.put('far', body, color, brake, strobe, dents)
    batch.put('body', body, color, brake, strobe, dents)
    if (!burnt) batch.put('glass', body, color, brake, strobe, dents)
    const bars = barred(kind), angle = -pose.steer * (bars ? 1 : 7)
    fork.makeRotationAxis(model.axis, angle).setPosition(model.pivot)
    batch.put('steer', wheel.multiplyMatrices(body, fork), color, brake, strobe)
    for (const { at, front } of model.hubs) {
      if (front && bars) wheel.multiplyMatrices(chassis, fork).multiply(turn.makeTranslation(at.x - model.pivot.x, at.y - model.pivot.y, at.z - model.pivot.z))
      else {
        wheel.copy(chassis).multiply(turn.makeTranslation(at.x, at.y, at.z))
        if (front) wheel.multiply(turn.makeRotationY(-pose.steer))
      }
      wheel.multiply(turn.makeRotationX(-pose.travel / model.r))
      if (at.x < -0.01) wheel.multiply(turn.makeRotationY(Math.PI)) // only the right one is modelled
      batch.put('wheel', wheel, color, 0, burnt ? BURNT : 0)
    }
  }

  /** A helicopter: it is where it says it is, whatever is below. */
  private fly(id: number, { kind, x, y = 0, z, heading, color: name }: Car, { pitch, roll, rotor, angle, landed }: NonNullable<Car['air']>, { dents, burnt }: State) {
    const batch = this.batches[kind], { model } = batch, { camera } = this
    let pose = this.poses.get(id)
    if (!pose) this.poses.set(id, (pose = { travel: 0, steer: 0, pitch: 0, lean: 0, speed: 0, body: new Matrix4(), level: 0, seen: true }))
    pose.seen = true
    const away = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z)
    this.sphere.center.set(x, y + 1.5, z)
    this.sphere.radius = 7.5
    pose.level = this.frustum.intersectsSphere(this.sphere) ? (away < NEAR * 1.3 ? 2 : 1) : away < 90 ? 1 : 0
    if (!pose.level) return
    body.makeRotationY(-heading).setPosition(x, y + LEAN, z).multiply(turn.makeRotationX(-pitch)).multiply(turn.makeRotationZ(-roll)).multiply(turn.makeTranslation(0, -LEAN, 0))
    pose.body.copy(body)
    if (landed) {
      turn.makeRotationY(-heading).setPosition(x, y + 0.02, z).scale(size.set(1.7, 1, 2.5))
      this.shade.setMatrixAt(this.shade.count++, turn)
    }
    let color = this.colors.get(name)
    if (!color) this.colors.set(name, (color = new Color(name)))
    const strobe = burnt ? BURNT : rotor > 0.1 && performance.now() % 1100 < 90 ? 4 : 0
    if (pose.level === 1) batch.put('far', body, color, 0, strobe, dents)
    else {
      batch.put('body', body, color, 0, strobe, dents)
      if (!burnt) batch.put('glass', body, color, 0, strobe, dents)
    }
    const disc = (r: number) => {
      if (rotor < 0.3 || this.discs.count >= 24) return
      this.discs.setMatrixAt(this.discs.count, turn.copy(wheel).scale(size.setScalar(r)))
      this.discs.setColorAt(this.discs.count++, power.setScalar((rotor - 0.3) / 0.7))
    }
    const { at } = model.hubs[0]
    wheel.copy(body).multiply(turn.makeTranslation(at.x, at.y, at.z)).multiply(turn.makeRotationY(angle))
    batch.put('wheel', wheel, color, 0, burnt ? BURNT : 0)
    disc(DISCS.main)
    wheel.copy(body).multiply(turn.makeTranslation(model.pivot.x, model.pivot.y, model.pivot.z)).multiply(turn.makeRotationX(angle * 4))
    batch.put('steer', wheel, color, 0, burnt ? BURNT : 0)
    wheel.multiply(turn.makeRotationZ(Math.PI / 2))
    disc(DISCS.tail)
  }

  /** Where somebody sits this frame, unless nobody could see them there: from afar the windows are dark. */
  seat(id: number, kind: Kind, name: string): Seat | null {
    const pose = this.poses.get(id), { model } = this.batches[kind], at = model.seats.get(name), bars = barred(kind)
    if (!pose?.seen || !at || !(bars ? pose.level : pose.level === 2)) return null
    place.multiplyMatrices(pose.body, at)
    // Nobody lets go of a wheel, however far it turns.
    return { matrix: place, helm: { pivot: pivot.copy(model.pivot).sub(spot.setFromMatrixPosition(at)), axis: model.axis, angle: bars ? -pose.steer : clamp(pose.steer * -7, 1.1) } }
  }

  /** Forget how everybody was leaning and rolling, so that the same drive looks the same again. */
  rest() {
    this.poses.clear()
  }

  finish() {
    for (const batch of Object.values(this.batches)) batch.finish()
    for (const mesh of [this.shade, this.lights, this.discs]) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
    }
    this.lights.instanceColor!.needsUpdate = this.discs.instanceColor!.needsUpdate = true
    for (const [id, pose] of this.poses) if (!pose.seen) this.poses.delete(id)
  }
}
