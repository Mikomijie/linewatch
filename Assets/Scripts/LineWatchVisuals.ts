import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"

/** Palette for an additive display: everything stays light, nothing relies on black. */
export const COLORS = {
  teal: new vec4(0.05, 0.72, 0.68, 1),
  amber: new vec4(1.0, 0.68, 0.12, 1),
  red: new vec4(1.0, 0.22, 0.2, 1),
  white: new vec4(0.96, 0.98, 0.98, 1),
  grey: new vec4(0.6, 0.63, 0.65, 1),
  green: new vec4(0.2, 0.85, 0.45, 1),
  ink: new vec4(0.03, 0.1, 0.12, 1),
  panel: new vec4(0.09, 0.3, 0.34, 1),
  clear: new vec4(0, 0, 0, 0)
}

export function withAlpha(c: vec4, a: number): vec4 {
  return new vec4(c.r, c.g, c.b, a)
}

export function node(name: string, parent: SceneObject, position: vec3 = vec3.zero(), tiltDeg: number = 0): SceneObject {
  const object = global.scene.createSceneObject(name)
  object.setParent(parent)
  object.layer = parent.layer
  const transform = object.getTransform()
  transform.setLocalPosition(position)
  transform.setLocalRotation(quat.angleAxis((tiltDeg * Math.PI) / 180, vec3.right()))
  return object
}

export function plate(
  name: string,
  parent: SceneObject,
  size: vec2,
  color: vec4,
  radius: number,
  position: vec3 = vec3.zero()
): RoundedRectangle {
  const object = node(name, parent, position)
  const rect = object.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
  rect.initialize()
  rect.size = size
  rect.cornerRadius = radius
  rect.backgroundColor = color
  return rect
}

export function outline(rect: RoundedRectangle, color: vec4, thickness: number): void {
  rect.border = true
  rect.borderSize = thickness
  rect.borderColor = color
}

/** `size` is the Lens Studio font size; 48 gives a cap height of roughly 1 cm. */
export function label(
  name: string,
  parent: SceneObject,
  text: string,
  size: number,
  color: vec4,
  position: vec3 = vec3.zero()
): Text {
  const object = node(name, parent, position)
  const component = object.createComponent("Component.Text") as Text
  component.text = text
  component.size = size
  component.textFill.color = color
  component.horizontalAlignment = HorizontalAlignment.Center
  component.verticalAlignment = VerticalAlignment.Center
  component.renderOrder = 20
  return component
}

export function tintedMaterial(source: Material, color: vec4): Material {
  const material = source.clone()
  material.mainPass.baseColor = color
  material.mainPass.blendMode = BlendMode.PremultipliedAlphaAuto
  material.mainPass.twoSided = true
  return material
}

function meshVisual(name: string, parent: SceneObject, position: vec3, material: Material): RenderMeshVisual {
  const object = node(name, parent, position)
  const visual = object.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
  visual.mainMaterial = material
  return visual
}

export function box(name: string, parent: SceneObject, size: vec3, position: vec3, material: Material): RenderMeshVisual {
  const builder = new MeshBuilder([{name: "position", components: 3}])
  builder.topology = MeshTopology.Triangles
  builder.indexType = MeshIndexType.UInt16
  const h = size.uniformScale(0.5)
  const corners = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
  ]
  corners.forEach((c) => builder.appendVerticesInterleaved([c[0] * h.x, c[1] * h.y, c[2] * h.z]))
  builder.appendIndices([
    4, 5, 6, 4, 6, 7, 1, 0, 3, 1, 3, 2, 3, 7, 6, 3, 6, 2,
    0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 0, 4, 7, 0, 7, 3
  ])
  const visual = meshVisual(name, parent, position, material)
  visual.mesh = builder.getMesh()
  builder.updateMesh()
  return visual
}

/**
 * Ring (or disc, when inner is 0) in the XY plane, filling clockwise from 12 o'clock.
 */
export class Ring {
  readonly visual: RenderMeshVisual
  private builder: MeshBuilder
  private shownSegments = -1
  private static readonly SEGMENTS = 60

  constructor(
    name: string,
    parent: SceneObject,
    private inner: number,
    private outer: number,
    readonly material: Material,
    position: vec3 = vec3.zero()
  ) {
    this.builder = new MeshBuilder([{name: "position", components: 3}])
    this.builder.topology = MeshTopology.Triangles
    this.builder.indexType = MeshIndexType.UInt16
    for (let i = 0; i <= Ring.SEGMENTS; i++) {
      const angle = Math.PI / 2 - (i / Ring.SEGMENTS) * Math.PI * 2
      const x = Math.cos(angle)
      const y = Math.sin(angle)
      this.builder.appendVerticesInterleaved([x * inner, y * inner, 0, x * outer, y * outer, 0])
    }
    this.visual = meshVisual(name, parent, position, material)
    this.visual.mesh = this.builder.getMesh()
    this.setFraction(1)
  }

  setFraction(fraction: number): void {
    const segments = Math.round(Math.max(0, Math.min(1, fraction)) * Ring.SEGMENTS)
    if (segments === this.shownSegments) return
    const current = Math.max(0, this.shownSegments)
    if (segments > current) {
      const indices: number[] = []
      for (let i = current; i < segments; i++) {
        const a = i * 2
        indices.push(a, a + 1, a + 3, a, a + 3, a + 2)
      }
      this.builder.appendIndices(indices)
    } else {
      this.builder.eraseIndices(segments * 6, current * 6)
    }
    this.shownSegments = segments
    this.builder.updateMesh()
  }

  setColor(color: vec4): void {
    this.material.mainPass.baseColor = color
  }
}
