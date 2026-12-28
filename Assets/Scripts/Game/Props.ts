import {label} from "../LineWatchVisuals"
import {Shapes} from "./Shapes"

const rgb = (r: number, g: number, b: number) => new vec4(r, g, b, 1)

/** Light, warm colours: the display is additive, so nothing relies on dark tones. */
export const PALETTE = {
  wood: rgb(0.66, 0.48, 0.32),
  woodEdge: rgb(0.52, 0.36, 0.24),
  steel: rgb(0.66, 0.76, 0.8),
  steelRim: rgb(0.82, 0.89, 0.92),
  skin: rgb(0.87, 0.62, 0.48),
  nail: rgb(0.96, 0.78, 0.72),
  cuff: rgb(0.32, 0.56, 0.86),
  white: rgb(0.95, 0.96, 0.95),
  offWhite: rgb(0.86, 0.88, 0.86),
  teal: rgb(0.1, 0.74, 0.69),
  tealDeep: rgb(0.06, 0.52, 0.5),
  amber: rgb(1.0, 0.7, 0.16),
  yellow: rgb(1.0, 0.85, 0.12),
  red: rgb(0.92, 0.22, 0.2),
  blood: rgb(0.8, 0.04, 0.07),
  blue: rgb(0.2, 0.5, 0.92),
  glass: rgb(0.72, 0.92, 0.98),
  rubber: rgb(0.95, 0.45, 0.2),
  metal: rgb(0.78, 0.8, 0.85),
  slot: rgb(0.2, 0.16, 0.1)
}

/** A flat caption lying on the table or on top of an object. */
function caption(shapes: Shapes, parent: SceneObject, text: string, size: number, color: vec4, position: vec3): Text {
  const holder = shapes.group(`${text}Label`, parent, position)
  holder.getTransform().setLocalRotation(quat.angleAxis(-Math.PI / 2, vec3.right()))
  return label("Caption", holder, text, size, color)
}

export function buildTable(shapes: Shapes, parent: SceneObject, width: number, depth: number): void {
  const table = shapes.group("ClinicTable", parent)
  shapes.slab(table, PALETTE.woodEdge, width, 1.1, depth, 2, new vec3(0, -1.6, 0))
  shapes.slab(table, PALETTE.wood, width - 0.8, 0.5, depth - 0.8, 1.6, new vec3(0, -0.5, 0))
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      shapes.lathe(table, PALETTE.woodEdge, [[0.7, 0], [1.1, 14]], new vec3(x * (width / 2 - 2.5), -15.6, z * (depth / 2 - 2.5)))
    }
  }
}

/** A practice hand, palm up, index finger pointing to the right. Origin is under the palm. */
export function buildHand(shapes: Shapes, parent: SceneObject): {root: SceneObject; fingertip: vec3} {
  const root = shapes.group("PracticeHand", parent)
  const skin = PALETTE.skin
  const at = (x: number, y: number, z: number) => new vec3(x, y, z)
  shapes.slab(root, skin, 4.6, 1.5, 4.8, 1.8, at(-0.4, 0, 0))
  shapes.capsule(root, skin, at(-4.4, 0.95, 0.1), at(-1.6, 0.85, 0.1), 1.25, 1.55)
  shapes.capsule(root, PALETTE.cuff, at(-5.8, 1.05, 0.1), at(-4.4, 1.05, 0.1), 1.5, 1.4)
  // Index nearest the player, little finger furthest; the index is the longest and held a little apart.
  const fingers: [number, number, number][] = [
    [1.75, 6.0, 0.62],
    [0.45, 4.7, 0.62],
    [-0.8, 4.3, 0.58],
    [-1.95, 3.4, 0.5]
  ]
  fingers.forEach(([z, reach, radius]) => {
    shapes.capsule(root, skin, at(1.2, 0.85, z * 0.85), at(3.2, 0.8, z), radius, radius * 0.94)
    shapes.capsule(root, skin, at(3.2, 0.8, z), at(reach, 0.72, z), radius * 0.94, radius * 0.82)
  })
  shapes.capsule(root, skin, at(-1.2, 0.8, 1.9), at(0.4, 0.75, 3.7), 0.95, 0.75)
  shapes.capsule(root, skin, at(0.4, 0.75, 3.7), at(1.9, 0.7, 4.2), 0.75, 0.6)
  return {root, fingertip: at(5.8, 1.25, 1.75)}
}

/** Safety lancet lying along X, needle pointing left. Origin is at its middle, on its underside. */
export function buildLancet(shapes: Shapes, parent: SceneObject): {root: SceneObject; tip: vec3} {
  const root = shapes.group("LancetModel", parent)
  const at = (x: number) => new vec3(x, 0.8, 0)
  shapes.capsule(root, PALETTE.blue, at(-1.2), at(2.2), 0.78)
  shapes.capsule(root, PALETTE.white, at(2.3), at(2.9), 0.85)
  shapes.capsule(root, PALETTE.white, at(-1.95), at(-1.35), 0.55, 0.72)
  shapes.capsule(root, PALETTE.metal, at(-3.3), at(-2.1), 0.04, 0.17)
  shapes.slab(root, PALETTE.teal, 1.1, 0.3, 0.7, 0.3, new vec3(0.5, 1.45, 0))
  return {root, tip: new vec3(-3.3, 0.8, 0)}
}

export function buildDropper(shapes: Shapes, parent: SceneObject): SceneObject {
  const root = shapes.group("Dropper", parent)
  const at = (z: number) => new vec3(0, 0.75, z)
  shapes.capsule(root, PALETTE.rubber, at(-3.9), at(-2.3), 0.75, 0.62)
  shapes.capsule(root, PALETTE.white, at(-1.9), at(-1.5), 0.62)
  shapes.capsule(root, PALETTE.glass, at(-1.3), at(2.4), 0.42)
  shapes.capsule(root, PALETTE.glass, at(2.5), at(4.1), 0.36, 0.1)
  return root
}

export function buildBuffer(shapes: Shapes, parent: SceneObject): SceneObject {
  const root = shapes.group("BufferBottle", parent)
  shapes.lathe(root, PALETTE.white, [[0, 0], [1.8, 0], [2.05, 0.35], [2.05, 4.6], [1.5, 5.6], [0.75, 6], [0.75, 6.4]])
  shapes.lathe(root, PALETTE.blue, [[2.09, 1.1], [2.09, 3.7]])
  shapes.lathe(root, PALETTE.teal, [[0.95, 6.3], [0.95, 7.3], [0.6, 7.5], [0.22, 8.4], [0, 8.4]])
  const front = shapes.group("BufferText", root, new vec3(0, 2.4, 2.15))
  label("Caption", front, "BUFFER", 17, PALETTE.white)
  return root
}

export function buildCassette(shapes: Shapes, parent: SceneObject): SceneObject {
  const root = shapes.group("GameCassette", parent)
  shapes.slab(root, PALETTE.white, 3.6, 1.0, 9.6, 1.1)
  shapes.slab(root, PALETTE.steel, 1.8, 0.14, 3.4, 0.3, new vec3(0, 0.96, -1.4))
  shapes.slab(root, PALETTE.white, 1.3, 0.1, 2.9, 0.2, new vec3(0, 1.08, -1.4))
  shapes.lathe(root, PALETTE.steel, [[1.05, 0], [1.05, 0.28], [0.75, 0.32], [0.5, 0.06], [0, 0.06]], new vec3(0, 1.0, 2.6))
  caption(shapes, root, "C", 14, PALETTE.slot, new vec3(-1.3, 1.05, -2.3))
  caption(shapes, root, "T", 14, PALETTE.slot, new vec3(-1.3, 1.05, -0.6))
  caption(shapes, root, "SIMULATED", 10, PALETTE.slot, new vec3(0, 1.05, 0.9))
  return root
}

export function buildSharpsBin(shapes: Shapes, parent: SceneObject): SceneObject {
  const root = shapes.group("SharpsBin", parent)
  shapes.lathe(root, PALETTE.yellow, [[0, 0], [2.9, 0], [3.4, 5.6]])
  shapes.lathe(root, PALETTE.red, [[3.65, 5.5], [3.65, 6.4], [3.1, 6.9], [1.7, 6.9]])
  shapes.disc(root, PALETTE.slot, 1.75, 0.1, new vec3(0, 6.82, 0))
  const front = shapes.group("SharpsText", root, new vec3(0, 3, 3.4))
  label("Caption", front, "SHARPS", 24, PALETTE.slot)
  return root
}

export function buildResultTray(shapes: Shapes, parent: SceneObject, name: string, color: vec4, width: number): SceneObject {
  const root = shapes.group(`${name}Tray`, parent)
  shapes.tray(root, PALETTE.offWhite, color, width, 6.4, 1.5)
  caption(shapes, root, name, 24, PALETTE.slot, new vec3(0, 0.52, 0))
  return root
}

export function buildInvalidBin(shapes: Shapes, parent: SceneObject): SceneObject {
  const root = shapes.group("InvalidBin", parent)
  shapes.lathe(root, PALETTE.amber, [[0, 0], [1.9, 0], [2.4, 3.4], [2.65, 3.6], [2.3, 3.7], [1.8, 0.5], [0, 0.5]])
  const front = shapes.group("InvalidText", root, new vec3(0, 1.7, 2.5))
  label("Caption", front, "INVALID", 19, PALETTE.slot)
  return root
}
