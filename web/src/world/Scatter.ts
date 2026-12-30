/** Thousands of identical objects: per-instance culling and level of detail, drawn with one InstancedMesh per level. */
import { Color, Frustum, InstancedMesh, Matrix4, Sphere, Vector3, type BufferGeometry, type Material, type PerspectiveCamera, type Scene } from 'three'
import { MIRRORED } from './water'

export interface Level {
  geometry: BufferGeometry
  material: Material
  /** Replacement for the shadow pass, for swaying or cut-out materials. */
  depth?: Material
  /** Farthest distance in metres at which this level is used. */
  until: number
  shadow?: boolean
  mirrored?: boolean
}

const SHADOW_KEEP = 70 // objects this close are drawn even outside the view, for the shadows they throw into it
const CELL = 90 // metres: whole squares of the map are ruled out before anybody looks at what stands in them
const sphere = new Sphere(), frustum = new Frustum(), view = new Matrix4(), forward = new Vector3()

export class Scatter {
  private readonly meshes: InstancedMesh[]
  private readonly used: number[]
  private readonly cells: { x: number; y: number; z: number; /** To the farthest object in it, and the scale of the largest. */ reach: number; scale: number; members: Uint32Array }[]
  private readonly eye = new Vector3(Infinity, 0, 0)
  private readonly look = new Vector3()

  /** `radius` and `lift` describe the bounding sphere of one unscaled object. */
  constructor(scene: Scene, private readonly matrices: Float32Array, private readonly levels: Level[], private readonly radius: number, private readonly lift: number, private readonly colors?: Color[]) {
    const count = matrices.length / 16, squares = new Map<string, number[]>()
    for (let i = 0; i < matrices.length; i += 16) {
      const key = `${Math.floor(matrices[i + 12] / CELL)},${Math.floor(matrices[i + 14] / CELL)}`, list = squares.get(key)
      if (list) list.push(i)
      else squares.set(key, [i])
    }
    this.cells = [...squares.values()].map((list) => {
      const mid = (k: number) => { let low = Infinity, high = -Infinity; for (const i of list) { low = Math.min(low, matrices[i + k]); high = Math.max(high, matrices[i + k]) } return (low + high) / 2 }
      const x = mid(12), y = mid(13), z = mid(14)
      let reach = 0, scale = 0
      for (const i of list) { reach = Math.max(reach, Math.hypot(matrices[i + 12] - x, matrices[i + 13] - y, matrices[i + 14] - z)); scale = Math.max(scale, matrices[i + 5]) }
      return { x, y, z, reach, scale, members: Uint32Array.from(list) }
    })
    this.used = levels.map(() => 0)
    this.meshes = levels.map((level) => {
      const mesh = new InstancedMesh(level.geometry, level.material, count && this.most(level.until))
      mesh.frustumCulled = false
      mesh.castShadow = level.shadow ?? true
      mesh.receiveShadow = true
      if (level.depth) mesh.customDepthMaterial = level.depth
      if (level.mirrored) mesh.layers.enable(MIRRORED)
      if (colors) mesh.setColorAt(0, new Color(1, 1, 1))
      mesh.count = 0
      mesh.matrixAutoUpdate = false
      scene.add(mesh)
      return mesh
    })
  }

  /** The most there can be within `reach` metres of anywhere, counted in whole squares. */
  private most(reach: number) {
    const squares = this.cells.map(({ members: { length, 0: i } }) => [Math.floor(this.matrices[i + 12] / CELL), Math.floor(this.matrices[i + 14] / CELL), length]), far = Math.ceil(reach / CELL)
    const span = (k: number) => { let low = Infinity, high = -Infinity; for (const s of squares) { low = Math.min(low, s[k]); high = Math.max(high, s[k]) } return [low, high - low + 1] }
    const [x0, nx] = span(0), [z0, nz] = span(1), sums = new Uint32Array((nx + 1) * (nz + 1)) // of everything north-west of a corner
    for (const [i, j, n] of squares) sums[(j - z0 + 1) * (nx + 1) + i - x0 + 1] = n
    for (let j = 1; j <= nz; j++) for (let i = 1; i <= nx; i++) { const at = j * (nx + 1) + i; sums[at] += sums[at - 1] + sums[at - nx - 1] - sums[at - nx - 2] }
    let most = 0
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = Math.max(0, i - far), b = Math.min(nx, i + far + 1), c = Math.max(0, j - far) * (nx + 1), d = Math.min(nz, j + far + 1) * (nx + 1)
      most = Math.max(most, sums[d + b] - sums[d + a] - sums[c + b] + sums[c + a])
    }
    return most
  }

  update(camera: PerspectiveCamera) {
    camera.getWorldDirection(forward)
    if (this.eye.distanceToSquared(camera.position) < 4 && this.look.dot(forward) > 0.9985) return
    this.eye.copy(camera.position)
    this.look.copy(forward)
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const { matrices, levels, meshes, used } = this, last = levels.at(-1)!.until
    used.fill(0)
    for (const cell of this.cells) {
      const away = Math.hypot(cell.x - camera.position.x, cell.z - camera.position.z)
      if (away - cell.reach > last) continue
      if (away - cell.reach > SHADOW_KEEP) {
        sphere.center.set(cell.x, cell.y, cell.z)
        sphere.radius = cell.reach + (this.radius + Math.abs(this.lift)) * cell.scale + 3 + (away + cell.reach) * 0.06
        if (!frustum.intersectsSphere(sphere)) continue
      }
      for (const i of cell.members) {
      const x = matrices[i + 12], y = matrices[i + 13], z = matrices[i + 14], distance = Math.hypot(x - camera.position.x, z - camera.position.z)
      if (distance > last) continue
      const scale = matrices[i + 5]
      if (distance > SHADOW_KEEP) {
        sphere.center.set(x, y + this.lift * scale, z)
        sphere.radius = this.radius * scale + 3 + distance * 0.06 // slack for the turns between two updates
        if (!frustum.intersectsSphere(sphere)) continue
      }
      let k = 0
      while (distance > levels[k].until) k++
      const at = used[k]++
      ;(meshes[k].instanceMatrix.array as Float32Array).set(matrices.subarray(i, i + 16), at * 16)
      if (this.colors) meshes[k].setColorAt(at, this.colors[i / 16])
      }
    }
    meshes.forEach((mesh, k) => {
      mesh.count = used[k]
      mesh.visible = used[k] > 0
      if (!used[k]) return
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.addUpdateRange(0, used[k] * 16)
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    })
  }
}

/** Placement as a matrix: x, y, z, clockwise heading and scale; `tilt` lifts the nose. */
export function place(out: Float32Array, at: number, x: number, y: number, z: number, heading: number, scale = 1, stretch = 1, tilt = 0) {
  const c = Math.cos(heading) * scale, s = Math.sin(heading) * scale, k = Math.cos(tilt), q = Math.sin(tilt)
  out.set([c, 0, s, 0, -s * q * stretch, scale * stretch * k, c * q * stretch, 0, -s * k, -q * scale, c * k, 0, x, y, z, 1], at * 16)
}
