import {Ring, COLORS, label, node, plate, outline, tintedMaterial, withAlpha} from "../LineWatchVisuals"
import {Grabbable} from "./Grabbable"
import {
  buildBuffer,
  buildCassette,
  buildDropper,
  buildHand,
  buildInvalidBin,
  buildLancet,
  buildResultTray,
  buildSharpsBin,
  buildTable,
  PALETTE
} from "./Props"
import {Shapes} from "./Shapes"

export type Step = "arriving" | "prick" | "dispose" | "stageComplete"
export type LancetState = "ready" | "used" | "disposed"

export const INSTRUCTIONS: {[step: string]: string} = {
  arriving: "A patient is here.",
  prick: "Pick up the lancet and touch the fingertip.",
  dispose: "Drag the used lancet into the sharps bin.",
  stageComplete: "Sharps binned safely. Stage 1 complete."
}

const PATIENT = "Amara"
const LANCET_HOME = new vec3(9.5, 0, 8)
const HAND_AT = new vec3(-9, 0.45, 2.5)
const SHARPS_AT = new vec3(14, 0, -7.5)
/** How close the needle must come to the fingertip, across the table, in cm. */
const TOUCH_RADIUS = 2.6
const BIN_RADIUS = 5

interface Tween {
  age: number
  length: number
  run: (t: number) => void
  done?: () => void
}

/**
 * Simulated training game: the player performs a malaria rapid test by hand.
 * Not for diagnosis. Stage 1 covers the finger prick and sharps disposal.
 * The object this is on marks the table top.
 */
@component
export class MalariaGame extends BaseScriptComponent {
  @input shaded: Material
  @input unlit: Material
  @input grabSound: AudioTrackAsset
  @input dropSound: AudioTrackAsset
  @input prickSound: AudioTrackAsset
  @input sharpsSound: AudioTrackAsset
  @input cardSound: AudioTrackAsset
  @input successSound: AudioTrackAsset
  @input nudgeSound: AudioTrackAsset

  step: Step = "arriving"
  lancetState: LancetState = "ready"
  /** Every sound played, in order. */
  readonly soundLog: string[] = []

  private shapes: Shapes
  private lancet: Grabbable
  private lancetTip: vec3
  private hand: SceneObject
  private fingertip: vec3
  private blood: SceneObject
  private card: SceneObject
  private instruction: Text
  private instructionCard: SceneObject
  private fingerRing: Ring
  private binRing: Ring
  private lancetRing: Ring
  private check: SceneObject
  private hovering = false
  private animating = false
  private tweens: Tween[] = []
  private audio: {[name: string]: AudioComponent} = {}

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => this.build())
  }

  get instructionText(): string {
    return this.instruction.text
  }

  get patientCardVisible(): boolean {
    return this.card.isEnabledInHierarchy
  }

  get handVisible(): boolean {
    return this.hand.isEnabledInHierarchy
  }

  get bloodVisible(): boolean {
    return this.blood.isEnabledInHierarchy
  }

  get lancetHeld(): boolean {
    return this.lancet.held
  }

  get lancetPosition(): vec3 {
    return this.lancet.position
  }

  get lancetHome(): vec3 {
    return LANCET_HOME
  }

  /** Where the lancet must be, across the table, for its needle to touch the fingertip. */
  get prickSpot(): vec3 {
    return this.fingertip.sub(this.lancetTip)
  }

  get sharpsSpot(): vec3 {
    return SHARPS_AT
  }

  private build() {
    const root = this.getSceneObject()
    this.shapes = new Shapes(this.shaded)
    const sounds: [string, AudioTrackAsset][] = [
      ["grab", this.grabSound],
      ["drop", this.dropSound],
      ["prick", this.prickSound],
      ["sharps", this.sharpsSound],
      ["card", this.cardSound],
      ["success", this.successSound],
      ["nudge", this.nudgeSound]
    ]
    sounds.forEach(([name, track]) => {
      const audio = root.createComponent("Component.AudioComponent") as AudioComponent
      audio.audioTrack = track
      this.audio[name] = audio
    })

    buildTable(this.shapes, root, 42, 27)
    this.buildProps(root)
    this.buildLancetItem(root)
    this.buildSigns(root)
    this.createEvent("UpdateEvent").bind(() => this.update())
    this.after(0.4, () => this.arrive())
    print("[MalariaGame] ready")
  }

  private buildProps(root: SceneObject) {
    const at = (object: SceneObject, x: number, y: number, z: number) => object.getTransform().setLocalPosition(new vec3(x, y, z))
    const patientTray = this.shapes.group("PatientTray", root, new vec3(-9, 0, 4))
    this.shapes.tray(patientTray, PALETTE.steel, PALETTE.steelRim, 16.5, 12, 1.1)

    const hand = buildHand(this.shapes, root)
    this.hand = hand.root
    at(this.hand, HAND_AT.x, HAND_AT.y, HAND_AT.z)
    this.fingertip = HAND_AT.add(hand.fingertip)
    this.hand.enabled = false

    this.blood = this.shapes.group("BloodDrop", root, this.fingertip.add(new vec3(0, 0.1, 0)))
    this.shapes.lathe(this.blood, PALETTE.blood, [[0, -0.1], [0.45, 0], [0.55, 0.3], [0.4, 0.62], [0.16, 0.84], [0, 0.9]], vec3.zero(), true)
    this.shapes.disc(this.blood, PALETTE.white, 0.1, 0.06, new vec3(-0.18, 0.66, 0.24))
    this.blood.enabled = false

    at(buildCassette(this.shapes, root), 3.5, 0, 4.5)
    at(buildDropper(this.shapes, root), 12.5, 0, 0.5)
    at(buildBuffer(this.shapes, root), 17.5, 0, 3.5)
    at(buildResultTray(this.shapes, root, "Positive", PALETTE.teal, 9), -14.5, 0, -8)
    at(buildResultTray(this.shapes, root, "Negative", PALETTE.steelRim, 9), -4.5, 0, -8)
    at(buildInvalidBin(this.shapes, root), 4.5, 0, -8)
    at(buildSharpsBin(this.shapes, root), SHARPS_AT.x, SHARPS_AT.y, SHARPS_AT.z)
  }

  private buildLancetItem(root: SceneObject) {
    this.lancet = new Grabbable({
      name: "Lancet",
      table: root,
      home: LANCET_HOME,
      colliderSize: new vec3(7.5, 3.4, 4),
      bounds: new vec2(19, 11),
      onGrab: () => {
        this.play("grab")
      },
      onRelease: () => this.releaseLancet()
    })
    const model = buildLancet(this.shapes, this.lancet.root)
    this.lancetTip = model.tip
    this.lancet.onHover = (hovering) => (this.hovering = hovering)
    this.lancet.canGrab = false
  }

  /** Cards, hints and the rings that show what can be picked up and where it goes. */
  private buildSigns(root: SceneObject) {
    this.card = node("PatientCard", root, new vec3(0, 17, -15), -12)
    const back = plate("Back", this.card, new vec2(25, 7.4), withAlpha(COLORS.panel, 0.97), 1.2)
    outline(back, COLORS.teal, 0.2)
    label("Name", this.card, `${PATIENT}  ·  Fever`, 58, COLORS.white, new vec3(0, 1.3, 0.1))
    label("Disclaimer", this.card, "Simulated training game · not for diagnosis · compressed timers", 24, COLORS.amber, new vec3(0, -2.1, 0.1))
    this.card.enabled = false

    this.instructionCard = node("InstructionCard", root, new vec3(0, 10, -14), -12)
    plate("Back", this.instructionCard, new vec2(31, 4), withAlpha(COLORS.panel, 0.97), 2)
    this.instruction = label("Instruction", this.instructionCard, INSTRUCTIONS.arriving, 40, COLORS.white, new vec3(0, 0, 0.1))
    this.instructionCard.enabled = false

    const ring = (name: string, inner: number, outer: number, color: vec4, position: vec3) => {
      const holder = node(name, root, position, -90)
      const made = new Ring("Ring", holder, inner, outer, tintedMaterial(this.unlit, color))
      holder.enabled = false
      return made
    }
    this.fingerRing = ring("FingerHint", 1.15, 1.5, COLORS.teal, this.fingertip.add(new vec3(0, 0.3, 0)))
    this.binRing = ring("BinHint", 4, 4.6, COLORS.teal, SHARPS_AT.add(new vec3(0, 0.15, 0)))
    this.lancetRing = ring("LancetHint", 3.9, 4.35, COLORS.teal, LANCET_HOME.add(new vec3(0, 0.15, 0)))

    this.check = node("Check", root, new vec3(SHARPS_AT.x, 10.5, SHARPS_AT.z))
    const stroke = (name: string, size: vec2, position: vec3, degrees: number) => {
      const bar = plate(name, this.check, size, COLORS.green, 0.35, position)
      bar.getTransform().setLocalRotation(quat.angleAxis((degrees * Math.PI) / 180, vec3.forward()))
    }
    stroke("Short", new vec2(1.8, 0.7), new vec3(-1, -0.45, 0), -45)
    stroke("Long", new vec2(3.6, 0.7), new vec3(0.75, 0.1, 0.05), 45)
    this.check.enabled = false
  }

  private arrive() {
    this.play("card")
    this.card.enabled = true
    const transform = this.card.getTransform()
    const rest = transform.getLocalPosition()
    this.tween(0.6, (t) => transform.setLocalPosition(rest.add(new vec3(0, (1 - t) * 5, 0))))
    this.after(0.7, () => {
      this.hand.enabled = true
      const hand = this.hand.getTransform()
      this.tween(0.5, (t) => hand.setLocalPosition(HAND_AT.add(new vec3((t - 1) * 5, 0, 0))))
      this.after(0.5, () => {
        this.lancet.canGrab = true
        this.setStep("prick")
      })
    })
  }

  private setStep(step: Step) {
    this.step = step
    this.instruction.text = INSTRUCTIONS[step]
    this.instructionCard.enabled = true
    this.pop(this.instructionCard)
  }

  private releaseLancet() {
    this.play("drop")
    const at = this.lancet.position
    if (this.lancetState === "ready") {
      this.lancet.moveTo(LANCET_HOME)
      return
    }
    if (this.acrossTable(at, SHARPS_AT) < BIN_RADIUS) {
      this.dispose()
      return
    }
    // A used sharp left on the table: keep it where it is, and say where it belongs.
    this.lancet.moveTo(new vec3(at.x, 0, at.z))
    this.play("nudge")
    this.pop(this.instructionCard)
  }

  private prick() {
    this.lancetState = "used"
    this.animating = true
    this.play("prick")
    const spot = this.prickSpot
    // A quick dip at the fingertip, then the lancet returns to the player's hand.
    this.tween(
      0.45,
      (t) => this.lancet.place(new vec3(spot.x - 0.5 + Math.sin(t * Math.PI) * 0.5, spot.y + 1.2 * (1 - Math.sin(t * Math.PI)), spot.z)),
      () => {
        this.animating = false
        this.blood.enabled = true
        const drop = this.blood.getTransform()
        this.tween(0.4, (t) => drop.setLocalScale(vec3.one().uniformScale(t * (1 + 0.5 * Math.sin(t * Math.PI)))))
        this.setStep("dispose")
        if (!this.lancet.held) this.lancet.moveTo(new vec3(spot.x + 4, 0, spot.z + 4))
      }
    )
  }

  private dispose() {
    this.lancetState = "disposed"
    this.lancet.canGrab = false
    this.lancet.interactable.enabled = false
    this.animating = true
    this.play("sharps")
    const from = this.lancet.position
    const above = new vec3(SHARPS_AT.x, 10, SHARPS_AT.z)
    const model = this.lancet.root.getTransform()
    this.tween(
      0.35,
      (t) => {
        this.lancet.place(vec3.lerp(from, above, t))
        model.setLocalRotation(quat.angleAxis((t * Math.PI) / 2, vec3.forward()))
      },
      () =>
        this.tween(
          0.35,
          (t) => this.lancet.place(vec3.lerp(above, new vec3(SHARPS_AT.x, 3, SHARPS_AT.z), t)),
          () => {
            this.animating = false
            this.lancet.root.enabled = false
            this.play("success")
            this.check.enabled = true
            this.pop(this.check)
            this.setStep("stageComplete")
          }
        )
    )
  }

  private update() {
    const dt = getDeltaTime()
    if (!this.animating) {
      this.lancet.update(dt, (carried) => {
        // Gently pull towards the place this object belongs.
        const spot = this.lancetState === "ready" ? this.prickSpot : SHARPS_AT
        const radius = this.lancetState === "ready" ? TOUCH_RADIUS * 1.8 : BIN_RADIUS
        const distance = this.acrossTable(carried, spot)
        if (this.step !== "prick" && this.lancetState === "ready") return carried
        if (distance > radius) return carried
        const height = this.lancetState === "ready" ? spot.y + 1.2 : 9.5
        return vec3.lerp(carried, new vec3(spot.x, height, spot.z), 0.65)
      })
      if (this.step === "prick" && this.lancet.held && this.acrossTable(this.lancet.position, this.prickSpot) < TOUCH_RADIUS) {
        this.prick()
      }
    }
    this.runTweens(dt)
    this.updateHints()
  }

  private updateHints() {
    const pulse = 1 + 0.08 * Math.sin(getTime() * 5)
    const show = (ring: Ring, visible: boolean, boost: boolean) => {
      const holder = ring.visual.getSceneObject().getParent()
      holder.enabled = visible
      holder.getTransform().setLocalScale(vec3.one().uniformScale((boost ? 1.18 : 1) * pulse))
    }
    const held = this.lancet.held
    const spot = this.lancet.position
    show(this.lancetRing, this.lancet.canGrab && !held && this.lancetState === "ready", this.hovering)
    show(this.fingerRing, this.step === "prick" && held, this.acrossTable(spot, this.prickSpot) < TOUCH_RADIUS * 1.8)
    show(this.binRing, this.step === "dispose", held && this.acrossTable(spot, SHARPS_AT) < BIN_RADIUS)
    const scale = this.lancet.canGrab && (held || this.hovering) ? 1.15 : 1
    this.lancet.root.getTransform().setLocalScale(vec3.one().uniformScale(scale))
  }

  private acrossTable(a: vec3, b: vec3): number {
    return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z))
  }

  private play(name: string) {
    this.soundLog.push(name)
    this.audio[name].play(1)
  }

  private pop(object: SceneObject) {
    const transform = object.getTransform()
    this.tween(0.3, (t) => transform.setLocalScale(vec3.one().uniformScale(1 + 0.12 * Math.sin(t * Math.PI))))
  }

  private tween(length: number, run: (t: number) => void, done?: () => void) {
    run(0)
    this.tweens.push({age: 0, length, run, done})
  }

  private after(seconds: number, done: () => void) {
    this.tween(seconds, () => {}, done)
  }

  private runTweens(dt: number) {
    const running = this.tweens
    this.tweens = []
    running.forEach((tween) => {
      tween.age += dt
      const t = Math.min(1, tween.age / tween.length)
      tween.run(t * t * (3 - 2 * t))
      if (t < 1) this.tweens.push(tween)
      else if (tween.done) tween.done()
    })
  }
}
