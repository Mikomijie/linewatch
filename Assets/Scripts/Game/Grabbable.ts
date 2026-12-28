import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {Interactor, InteractorTriggerType, TargetingMode} from "InteractionKit.lspkg/Core/Interactor/Interactor"

const LIFT = 4.5
const FOLLOW = 22

export interface GrabbableConfig {
  name: string
  /** The table; positions below are in its local space, y = 0 at the surface. */
  table: SceneObject
  home: vec3
  colliderSize: vec3
  /** Keeps the object over the table: half width and half depth. */
  bounds: vec2
  onGrab: () => void
  onRelease: () => void
}

/**
 * Pick up, carry and put down. A near hand carries the object with it; a ray (mouse or
 * far pinch) drags it across a plane just above the table, so up the screen means further away.
 */
export class Grabbable {
  readonly root: SceneObject
  readonly interactable: Interactable
  onHover: (hovering: boolean) => void = () => {}
  canGrab = true

  private interactor: Interactor | null = null
  private offset = vec3.zero()
  private direct = false
  private goal: vec3

  constructor(private config: GrabbableConfig) {
    this.root = global.scene.createSceneObject(`${config.name}Item`)
    this.root.setParent(config.table)
    this.root.layer = config.table.layer
    this.root.getTransform().setLocalPosition(config.home)
    this.goal = config.home

    const target = global.scene.createSceneObject(config.name)
    target.setParent(this.root)
    target.layer = this.root.layer
    target.getTransform().setLocalPosition(new vec3(0, config.colliderSize.y / 2, 0))
    const collider = target.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = config.colliderSize
    collider.shape = shape
    collider.fitVisual = false
    this.interactable = target.createComponent(Interactable.getTypeName()) as Interactable
    this.interactable.onHoverEnter.add(() => this.onHover(true))
    this.interactable.onHoverExit.add(() => this.onHover(false))
    this.interactable.onTriggerStart.add((event) => this.grab(event.interactor))
    this.interactable.onTriggerEnd.add(() => this.release())
    this.interactable.onTriggerEndOutside.add(() => this.release())
    this.interactable.onTriggerCanceled.add(() => this.release())
  }

  get held(): boolean {
    return this.interactor !== null
  }

  get position(): vec3 {
    return this.root.getTransform().getLocalPosition()
  }

  /** Where the object is heading; snapping code may bend this. */
  get target(): vec3 {
    return this.goal
  }

  moveTo(position: vec3): void {
    this.goal = position
  }

  /** Jump there now, without easing. */
  place(position: vec3): void {
    this.goal = position
    this.root.getTransform().setLocalPosition(position)
  }

  /** Call every frame. `magnet` may pull the carried position towards a resting place. */
  update(dt: number, magnet?: (carried: vec3) => vec3): void {
    if (this.interactor) {
      if (this.interactor.currentTrigger === InteractorTriggerType.None) {
        this.release()
      } else {
        const point = this.pointerOnTable(this.interactor)
        if (point) {
          const b = this.config.bounds
          const carried = new vec3(
            Math.max(-b.x, Math.min(b.x, point.x + this.offset.x)),
            this.config.home.y + LIFT,
            Math.max(-b.y, Math.min(b.y, point.z + this.offset.z))
          )
          this.goal = magnet ? magnet(carried) : carried
        }
      }
    }
    const transform = this.root.getTransform()
    const now = transform.getLocalPosition()
    transform.setLocalPosition(vec3.lerp(now, this.goal, 1 - Math.exp(-FOLLOW * dt)))
  }

  private grab(interactor: Interactor): void {
    if (!this.canGrab || this.interactor) return
    this.direct = (interactor.activeTargetingMode & (TargetingMode.Direct | TargetingMode.Poke)) !== 0
    this.interactor = interactor
    const point = this.pointerOnTable(interactor)
    // Keep the grab point under the pointer, so nothing jumps.
    this.offset = point ? this.position.sub(point) : vec3.zero()
    this.config.onGrab()
  }

  private release(): void {
    if (!this.interactor) return
    this.interactor = null
    this.config.onRelease()
  }

  private pointerOnTable(interactor: Interactor): vec3 | null {
    const start = interactor.startPoint
    if (!start) return null
    const toTable = this.config.table.getTransform().getInvertedWorldTransform()
    const origin = toTable.multiplyPoint(start)
    if (this.direct) return origin
    const direction = interactor.direction
    if (!direction) return null
    const along = toTable.multiplyDirection(direction)
    const height = this.config.home.y + LIFT
    if (along.y > -0.05) return null
    const distance = (height - origin.y) / along.y
    return distance > 0 ? origin.add(along.uniformScale(distance)) : null
  }
}
