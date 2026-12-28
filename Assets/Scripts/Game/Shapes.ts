/**
 * Small solid shapes built in code. Shading is baked into the UVs: each vertex looks up a
 * grey ramp according to how much it faces a fixed light, so objects read as 3D with an
 * unlit material and keep their exact colours.
 */
const LIGHT = new vec3(-0.35, 0.8, 0.48).normalize()
const SIDES = 28

export type Point = [number, number]

interface Geometry {
  vertices: number[]
  indices: number[]
  count: number
}

export class Shapes {
  private ramp: Texture
  private materials: {[key: string]: Material} = {}

  constructor(private source: Material) {
    const width = 64
    this.ramp = ProceduralTextureProvider.create(width, 1, Colorspace.RGBA)
    const pixels = new Uint8Array(width * 4)
    for (let i = 0; i < width; i++) {
      const value = Math.round((i / (width - 1)) * 255)
      pixels.set([value, value, value, 255], i * 4)
    }
    ;(this.ramp.control as ProceduralTextureProvider).setPixels(0, 0, width, 1, pixels)
  }

  /** One shared material per colour. */
  material(color: vec4): Material {
    const key = `${color.r},${color.g},${color.b}`
    if (!this.materials[key]) {
      const material = this.source.clone()
      material.mainPass.baseTex = this.ramp
      material.mainPass.baseColor = color
      material.mainPass.twoSided = true
      this.materials[key] = material
    }
    return this.materials[key]
  }

  /** A shape turned on a lathe around +Y, from [radius, height] points listed bottom to top. */
  lathe(parent: SceneObject, color: vec4, profile: Point[], position: vec3 = vec3.zero(), smooth = false, rotation?: quat): SceneObject {
    const geometry: Geometry = {vertices: [], indices: [], count: 0}
    const rotate = rotation ? (v: vec3) => rotation.multiplyVec3(v) : (v: vec3) => v
    const segmentNormal = (i: number): Point => {
      const dr = profile[i + 1][0] - profile[i][0]
      const dy = profile[i + 1][1] - profile[i][1]
      const length = Math.sqrt(dr * dr + dy * dy) || 1
      return [dy / length, -dr / length]
    }
    for (let i = 0; i < profile.length - 1; i++) {
      const first = geometry.count
      for (let end = 0; end < 2; end++) {
        const p = i + end
        let normal = segmentNormal(i)
        const other = end === 0 ? i - 1 : i + 1
        if (smooth && other >= 0 && other < profile.length - 1) {
          const n = segmentNormal(other)
          normal = [(normal[0] + n[0]) / 2, (normal[1] + n[1]) / 2]
        }
        for (let s = 0; s <= SIDES; s++) {
          const a = (s / SIDES) * Math.PI * 2
          const point = rotate(new vec3(Math.cos(a) * profile[p][0], profile[p][1], Math.sin(a) * profile[p][0]))
          const facing = rotate(new vec3(Math.cos(a) * normal[0], normal[1], Math.sin(a) * normal[0]).normalize())
          this.vertex(geometry, point, facing)
        }
      }
      for (let s = 0; s < SIDES; s++) {
        const a = first + s
        const b = a + SIDES + 1
        geometry.indices.push(a, b, b + 1, a, b + 1, a + 1)
      }
    }
    return this.finish(parent, color, geometry, position)
  }

  /** A rod with rounded ends between two points; the ends may differ in thickness. */
  capsule(parent: SceneObject, color: vec4, from: vec3, to: vec3, fromRadius: number, toRadius: number = fromRadius): SceneObject {
    const axis = to.sub(from)
    const length = axis.length
    const profile: Point[] = []
    const steps = 6
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + (i / steps) * (Math.PI / 2)
      profile.push([Math.cos(a) * fromRadius, Math.sin(a) * fromRadius])
    }
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * (Math.PI / 2)
      profile.push([Math.cos(a) * toRadius, length + Math.sin(a) * toRadius])
    }
    const direction = axis.normalize()
    const rotation = direction.y < -0.999 ? quat.angleAxis(Math.PI, vec3.right()) : quat.rotationFromTo(vec3.up(), direction)
    return this.lathe(parent, color, profile, from, true, rotation)
  }

  disc(parent: SceneObject, color: vec4, radius: number, height: number, position: vec3 = vec3.zero()): SceneObject {
    const bevel = Math.min(radius * 0.25, height * 0.35)
    return this.lathe(parent, color, [[0, 0], [radius, 0], [radius, height - bevel], [radius - bevel, height], [0, height]], position)
  }

  /** A box standing on y = 0 with rounded vertical corners and a bevelled top edge. */
  slab(parent: SceneObject, color: vec4, width: number, height: number, depth: number, corner: number, position: vec3 = vec3.zero()): SceneObject {
    const bevel = Math.min(height * 0.3, 0.35, corner)
    const outline = this.roundedOutline(width, depth, corner)
    const inner = this.roundedOutline(width - bevel * 2, depth - bevel * 2, Math.max(0.05, corner - bevel))
    const geometry: Geometry = {vertices: [], indices: [], count: 0}
    const ring = (from: typeof outline, to: typeof outline, y0: number, y1: number, lift: number) => {
      for (let i = 0; i < outline.length; i++) {
        const j = (i + 1) % outline.length
        const first = geometry.count
        const corners: [typeof outline, number, number][] = [[from, i, y0], [from, j, y0], [to, j, y1], [to, i, y1]]
        corners.forEach(([shape, k, y]) => {
          this.vertex(geometry, new vec3(shape[k].x, y, shape[k].z), new vec3(shape[k].nx, lift, shape[k].nz).normalize())
        })
        geometry.indices.push(first, first + 2, first + 1, first, first + 3, first + 2)
      }
    }
    ring(outline, outline, 0, height - bevel, 0)
    ring(outline, inner, height - bevel, height, 1)
    const centre = geometry.count
    this.vertex(geometry, new vec3(0, height, 0), vec3.up())
    inner.forEach((p) => this.vertex(geometry, new vec3(p.x, height, p.z), vec3.up()))
    for (let i = 0; i < inner.length; i++) {
      geometry.indices.push(centre, centre + 1 + ((i + 1) % inner.length), centre + 1 + i)
    }
    return this.finish(parent, color, geometry, position)
  }

  /** A shallow open tray: a floor with a raised rim. */
  tray(parent: SceneObject, floor: vec4, rim: vec4, width: number, depth: number, height: number, position: vec3 = vec3.zero()): SceneObject {
    const root = this.group("Tray", parent, position)
    this.slab(root, floor, width, 0.45, depth, 1.2)
    const t = 0.7
    this.slab(root, rim, width, height, t, 0.35, new vec3(0, 0, -depth / 2 + t / 2))
    this.slab(root, rim, width, height, t, 0.35, new vec3(0, 0, depth / 2 - t / 2))
    this.slab(root, rim, t, height, depth - t, 0.35, new vec3(-width / 2 + t / 2, 0, 0))
    this.slab(root, rim, t, height, depth - t, 0.35, new vec3(width / 2 - t / 2, 0, 0))
    return root
  }

  group(name: string, parent: SceneObject, position: vec3 = vec3.zero()): SceneObject {
    const object = global.scene.createSceneObject(name)
    object.setParent(parent)
    object.layer = parent.layer
    object.getTransform().setLocalPosition(position)
    return object
  }

  private roundedOutline(width: number, depth: number, corner: number): {x: number; z: number; nx: number; nz: number}[] {
    const r = Math.min(corner, width / 2, depth / 2)
    const centres = [
      [width / 2 - r, depth / 2 - r],
      [-width / 2 + r, depth / 2 - r],
      [-width / 2 + r, -depth / 2 + r],
      [width / 2 - r, -depth / 2 + r]
    ]
    const points: {x: number; z: number; nx: number; nz: number}[] = []
    centres.forEach(([cx, cz], quarter) => {
      for (let i = 0; i <= 5; i++) {
        const a = ((quarter + i / 5) * Math.PI) / 2
        points.push({x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a)})
      }
    })
    return points
  }

  private vertex(geometry: Geometry, point: vec3, normal: vec3): void {
    const shade = 0.56 + 0.43 * Math.max(0, normal.dot(LIGHT))
    geometry.vertices.push(point.x, point.y, point.z, shade, 0.5)
    geometry.count++
  }

  private finish(parent: SceneObject, color: vec4, geometry: Geometry, position: vec3): SceneObject {
    const builder = new MeshBuilder([
      {name: "position", components: 3},
      {name: "texture0", components: 2}
    ])
    builder.topology = MeshTopology.Triangles
    builder.indexType = MeshIndexType.UInt16
    builder.appendVerticesInterleaved(geometry.vertices)
    builder.appendIndices(geometry.indices)
    const object = this.group("Shape", parent, position)
    const visual = object.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    visual.mainMaterial = this.material(color)
    visual.mesh = builder.getMesh()
    builder.updateMesh()
    return object
  }
}
