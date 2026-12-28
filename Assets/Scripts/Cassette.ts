import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {box, COLORS, label, node, outline, plate, Ring, tintedMaterial, withAlpha} from "./LineWatchVisuals"

export type CassetteState = "placed" | "counting" | "ready" | "expiring" | "expired" | "logged"
export type Result = "Positive" | "Negative" | "Invalid" | "Expired"

export interface Timing {
  readyAt: number
  expiringAt: number
  expiredAt: number
}

/** Upright elements lean back so they face a worker looking down at the table. */
export const TILT = -40

/** Pre-set answer for each simulated test. The Lens never reads lines: these are what it drew. */
export const CASES: {truth: Result; label: string; testLine: number}[] = [
  {truth: "Positive", label: "Clear positive", testLine: 1},
  {truth: "Positive", label: "Faint positive", testLine: 0.25},
  {truth: "Negative", label: "Negative", testLine: 0}
]

const LINE_COLOR = new vec4(0.62, 0.05, 0.24, 1)
const FLASH_SECONDS = 0.5
const MESSAGE_SECONDS = 4

const RESULT_MESSAGES: Record<string, {text: string; color: vec4}> = {
  Positive: {text: "Refer for ACT treatment.\nRecord patient details.", color: COLORS.green},
  Negative: {text: "No parasite detected.\nIf symptoms persist,\nretest in 24 hours.", color: COLORS.white},
  Invalid: {text: "Control line absent —\ndiscard cassette,\nretest with new kit.", color: COLORS.amber}
}

export function formatRemaining(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds))
  if (whole < 60) return `${whole} s`
  const rest = whole % 60
  return `${Math.floor(whole / 60)}:${rest < 10 ? "0" : ""}${rest}`
}

/** One stand-in RDT cassette with its patient tag, timer ring and messages. */
export class Cassette {
  state: CassetteState = "placed"
  result: Result | null = null
  loggedAt: Date | null = null
  readonly name: string
  readonly root: SceneObject

  private startTime = 0
  private lineFade = 1
  private controlLine: Material
  private testLine: Material
  private stateTime = 0
  private pulseTime = -10
  private noticeTime = -10
  private messageTime = -10
  private pendingNotice: string | null = null

  private body: SceneObject
  private ghost: RoundedRectangle
  private highlight: SceneObject
  private highlightMaterial: Material
  private ring: Ring
  private ringTrack: Ring
  private ringHint: Text
  private tag: SceneObject
  private dial: SceneObject
  private message: Text
  private messagePlate: RoundedRectangle
  private expiringText: Text
  private notice: Text
  private alsoReady: SceneObject
  private alsoReadyDot: Ring
  private check: SceneObject
  private bodyMaterials: {material: Material; color: vec4}[] = []

  constructor(
    readonly patient: number,
    slot: SceneObject,
    material: Material,
    private timing: Timing,
    onPinch: (cassette: Cassette) => void
  ) {
    this.name = `Patient ${patient}`
    this.root = node(`Cassette${patient}`, slot)

    const mat = (color: vec4) => tintedMaterial(material, color)
    const bodyMat = (color: vec4) => {
      const m = mat(color)
      this.bodyMaterials.push({material: m, color})
      return m
    }

    // Stand-in RDT: 12 cm casing, round sample well near the worker, result window further away.
    this.body = node("Model", this.root)
    box("Casing", this.body, new vec3(3.6, 1, 12), new vec3(0, 0.5, 0), bodyMat(new vec4(0.82, 0.85, 0.84, 1)))
    const well = node("SampleWell", this.body, new vec3(0, 1.03, 3.6), -90)
    new Ring("Rim", well, 0.75, 1.15, bodyMat(COLORS.teal))
    new Ring("Hole", well, 0, 0.75, bodyMat(new vec4(0.55, 0.12, 0.14, 1)), new vec3(0, 0, 0.02))
    box("ResultWindow", this.body, new vec3(1.6, 0.06, 4), new vec3(0, 1.03, -1.4), bodyMat(new vec4(0.98, 0.97, 0.95, 1)))
    // Control line far from the sample well, test line nearer to it, as on a real strip.
    const line = (name: string, z: number) => {
      const material = mat(withAlpha(LINE_COLOR, 0))
      box(name, this.body, new vec3(1.5, 0.02, 0.3), new vec3(0, 1.08, z), material).renderOrder = 2
      return material
    }
    this.controlLine = line("ControlLine", -2.3)
    this.testLine = line("TestLine", -0.7)
    label("MarkC", node("MarkC", this.body, new vec3(-1.45, 1.06, -2.3), -90), "C", 22, COLORS.ink)
    label("MarkT", node("MarkT", this.body, new vec3(-1.45, 1.06, -0.7), -90), "T", 22, COLORS.ink)
    label("SimulatedLabel", node("Simulated", this.body, new vec3(0, 1.06, 1.45), -90), "SIMULATED", 20, COLORS.ink)

    const flat = node("Flat", this.root, new vec3(0, 1.12, 0), -90)
    // A hollow frame of bars: a clear-filled plate would hide the window and lines under it.
    this.highlight = node("Highlight", this.root, new vec3(0, 1.1, -1.4))
    this.highlightMaterial = mat(COLORS.teal)
    for (const side of [-1, 1]) {
      box("Side", this.highlight, new vec3(0.22, 0.06, 4.6), new vec3(side * 0.95, 0, 0), this.highlightMaterial)
      box("End", this.highlight, new vec3(2.12, 0.06, 0.22), new vec3(0, 0, side * 2.3), this.highlightMaterial)
    }
    this.ghost = plate("Ghost", flat, new vec2(3.8, 12.2), COLORS.clear, 1, new vec3(0, 0, -1))
    outline(this.ghost, withAlpha(COLORS.grey, 0.32), 0.14)

    const dial = node("Ring", this.root, new vec3(0, 7.5, -1), TILT)
    this.dial = dial
    this.ringTrack = new Ring("Track", dial, 2.5, 3, mat(withAlpha(COLORS.grey, 0.18)))
    this.ring = new Ring("Progress", dial, 2.5, 3, mat(withAlpha(COLORS.amber, 0.5)), new vec3(0, 0, 0.05))
    this.ringHint = label("Hint", dial, "Pinch\nto start", 26, COLORS.white)

    this.tag = node("PatientTag", this.root, new vec3(0, 12.8, -2), TILT)
    plate("Band", this.tag, new vec2(9, 2.4), COLORS.white, 0.4)
    plate("Stripe", this.tag, new vec2(0.6, 2.4), COLORS.teal, 0.2, new vec3(-4.2, 0, 0.05))
    label("Name", this.tag, this.name, 40, COLORS.ink, new vec3(0.2, 0, 0.1))

    const card = node("MessageCard", this.root, new vec3(0, 18, -3), TILT)
    this.messagePlate = plate("Back", card, new vec2(17, 6.4), withAlpha(COLORS.panel, 0.96), 0.8)
    this.message = label("Message", card, "", 34, COLORS.white, new vec3(0, 0, 0.1))
    card.enabled = false

    this.expiringText = label("Expiring", node("ExpiringAnchor", this.root, new vec3(0, 7, 0), TILT), "Read soon — expiring", 30, COLORS.amber)
    this.notice = label("Notice", node("NoticeAnchor", this.root, new vec3(0, 16.5, -3), TILT), "", 32, COLORS.teal)
    this.expiringText.getSceneObject().enabled = false
    this.notice.getSceneObject().enabled = false

    this.alsoReady = node("AlsoReady", this.root, new vec3(0, 9.9, -1.5), TILT)
    this.alsoReadyDot = new Ring("Dot", this.alsoReady, 0, 0.8, mat(COLORS.teal))
    label("Caption", this.alsoReady, "also ready", 26, COLORS.teal, new vec3(0, -1.6, 0))
    this.alsoReady.enabled = false

    this.check = node("Checkmark", this.root, new vec3(0, 4, 0), TILT)
    const short = box("Short", this.check, new vec3(1.6, 0.5, 0.2), new vec3(-0.9, -0.3, 0), mat(COLORS.white))
    short.getSceneObject().getTransform().setLocalRotation(quat.angleAxis(-Math.PI / 4, vec3.forward()))
    const long = box("Long", this.check, new vec3(3, 0.5, 0.2), new vec3(0.65, 0.2, 0), mat(COLORS.white))
    long.getSceneObject().getTransform().setLocalRotation(quat.angleAxis(Math.PI / 4, vec3.forward()))
    this.check.enabled = false

    this.ghost.getSceneObject().enabled = false
    this.highlight.enabled = false
    this.ring.setFraction(0)

    // Generous pinch volume: gloved hands.
    const collider = this.root.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(7, 5, 14)
    collider.shape = shape
    collider.fitVisual = false
    const interactable = this.root.createComponent(Interactable.getTypeName()) as Interactable
    const scaleTo = (s: number) => this.body.getTransform().setLocalScale(new vec3(s, s, s))
    interactable.onHoverEnter.add(() => scaleTo(1.12))
    interactable.onHoverExit.add(() => scaleTo(1))
    interactable.onTriggerEnd.add(() => onPinch(this))
  }

  /** What the simulated strip really showed, e.g. "Faint positive". */
  get truthLabel(): string {
    return CASES[this.patient - 1].label
  }

  /** Did the worker's answer match the strip? Null when nobody read it. */
  get isCorrect(): boolean | null {
    if (this.result === null || this.result === "Expired") return null
    return this.result === CASES[this.patient - 1].truth
  }

  /** The lesson to show after a missed reading. */
  get reminder(): string {
    if (this.isCorrect !== false) return ""
    if (this.result === "Invalid") return "Remember: the control line was there, so the test was valid."
    return CASES[this.patient - 1].truth === "Positive"
      ? "Remember: any visible line means positive."
      : "Remember: positive needs a test line as well as the control line."
  }

  get tagVisible(): boolean {
    return this.tag.isEnabledInHierarchy
  }

  get controlLineStrength(): number {
    return this.controlLine.mainPass.baseColor.a
  }

  get testLineStrength(): number {
    return this.testLine.mainPass.baseColor.a
  }

  get isActive(): boolean {
    return this.state === "counting" || this.state === "ready" || this.state === "expiring"
  }

  get isReadable(): boolean {
    return this.state === "ready" || this.state === "expiring"
  }

  get isFinished(): boolean {
    return this.state === "logged" || this.state === "expired"
  }

  get remaining(): number {
    return this.timing.readyAt - (getTime() - this.startTime)
  }

  /** Text currently visible on the card above the cassette, or "". */
  get visibleMessage(): string {
    return this.message.getSceneObject().isEnabledInHierarchy ? this.message.text : ""
  }

  get ringColor(): vec4 {
    return this.ring.material.mainPass.baseColor
  }

  get showsCheckmark(): boolean {
    return this.check.isEnabledInHierarchy
  }

  get showsAlsoReady(): boolean {
    return this.alsoReady.isEnabledInHierarchy
  }

  start(): void {
    this.startTime = getTime()
    this.setState("counting")
    this.ringHint.getSceneObject().enabled = false
  }

  blockEarlyRead(): void {
    this.pulseTime = getTime()
    this.messageTime = getTime()
    this.showMessage(`Not yet — ${formatRemaining(this.remaining)} remaining.`, COLORS.red, 10, 3)
  }

  logResult(result: Result): void {
    this.result = result
    this.loggedAt = new Date()
    this.setState("logged")
    this.messageTime = getTime()
    const entry = RESULT_MESSAGES[result]
    this.showMessage(entry.text, entry.color, 17, 6.4)
    this.highlight.enabled = true
    this.highlightMaterial.mainPass.baseColor = entry.color
    this.ring.visual.getSceneObject().enabled = false
    this.ringTrack.visual.getSceneObject().enabled = false
    this.expiringText.getSceneObject().enabled = false
    this.alsoReady.enabled = false
    this.notice.getSceneObject().enabled = false
    this.pendingNotice = null
  }

  /** Shows "what you missed" once the worker looks back at this cassette. */
  queueNotice(text: string): void {
    this.pendingNotice = text
  }

  /** Advances the timer. Returns the new state when it changed this frame. */
  tick(): CassetteState | null {
    if (!this.isActive) return null
    const elapsed = getTime() - this.startTime
    let next: CassetteState = "counting"
    if (elapsed >= this.timing.expiredAt) next = "expired"
    else if (elapsed >= this.timing.expiringAt) next = "expiring"
    else if (elapsed >= this.timing.readyAt) next = "ready"
    if (next === this.state) return null
    this.setState(next)
    if (next === "expired") {
      this.result = "Expired"
      this.loggedAt = new Date()
      this.showMessage("Expired — result unreliable.\nRetest needed.", COLORS.white, 17, 4.4)
    } else if (next === "ready") {
      this.message.getSceneObject().getParent().enabled = false
    }
    return next
  }

  /** Lines appear gradually during the countdown and are complete when the test is ready. */
  private drawLines(): void {
    const elapsed = this.startTime > 0 ? getTime() - this.startTime : 0
    const appear = (from: number, to: number) =>
      Math.max(0, Math.min(1, (elapsed / this.timing.readyAt - from) / (to - from)))
    const test = CASES[this.patient - 1].testLine
    this.controlLine.mainPass.baseColor = withAlpha(LINE_COLOR, appear(0.25, 0.75) * this.lineFade)
    this.testLine.mainPass.baseColor = withAlpha(LINE_COLOR, appear(0.45, 1) * test * this.lineFade)
  }

  render(focused: boolean, inView: boolean, summaryUp: boolean): void {
    const now = getTime()
    const since = now - this.stateTime
    this.drawLines()

    if (this.pendingNotice && inView) {
      this.notice.text = this.pendingNotice
      this.pendingNotice = null
      this.noticeTime = now
    }
    this.notice.getSceneObject().enabled = now - this.noticeTime < 3

    const card = this.message.getSceneObject().getParent()
    if (card.enabled && this.state !== "expired" && now - this.messageTime > MESSAGE_SECONDS) card.enabled = false

    if (this.state === "counting") {
      const pulsing = now - this.pulseTime < 1.2
      const beat = 0.5 + 0.5 * Math.cos((now - this.pulseTime) * Math.PI * 5)
      this.ring.setFraction(Math.max(0, this.remaining) / this.timing.readyAt)
      this.ring.setColor(pulsing ? withAlpha(COLORS.red, 0.5 + 0.5 * beat) : withAlpha(COLORS.amber, 0.5))
      const s = pulsing ? 1 + 0.15 * beat : 1
      this.ring.visual.getSceneObject().getTransform().setLocalScale(new vec3(s, s, 1))
    } else if (this.isReadable) {
      // The ring turns teal, then dissolves into the highlight around the result window.
      const fade = Math.max(0, 1 - since / 1.0)
      this.ring.setFraction(1)
      this.ring.setColor(withAlpha(COLORS.teal, this.state === "ready" ? fade : 0))
      this.ringTrack.visual.getSceneObject().enabled = false
      this.highlight.enabled = true
      this.highlightMaterial.mainPass.baseColor = this.state === "expiring" ? COLORS.amber : COLORS.teal
      this.expiringText.getSceneObject().enabled = this.state === "expiring"
      this.alsoReady.enabled = !focused && since > (this.state === "ready" ? 1 : 0)
      const beat = 1 + 0.25 * Math.sin(now * 5)
      this.alsoReadyDot.visual.getSceneObject().getTransform().setLocalScale(new vec3(beat, beat, 1))
    } else if (this.state === "expired") {
      this.ring.setFraction(1)
      this.ring.setColor(COLORS.grey)
      this.ring.visual.getSceneObject().getTransform().setLocalScale(vec3.one())
      this.ringTrack.visual.getSceneObject().enabled = false
      this.highlight.enabled = false
      this.expiringText.getSceneObject().enabled = false
      this.alsoReady.enabled = false
      this.dim(0.45)
    } else if (this.state === "logged") {
      const flashing = since < FLASH_SECONDS
      this.messagePlate.backgroundColor = flashing
        ? withAlpha(RESULT_MESSAGES[this.result as string].color, 0.55)
        : withAlpha(COLORS.panel, 0.96)
      this.highlight.enabled = flashing
      // Fade to a ghost outline so the table layout stays readable.
      if (since > FLASH_SECONDS) {
        this.dim(Math.max(0.12, 1 - (since - FLASH_SECONDS)))
        this.ghost.getSceneObject().enabled = true
        this.check.enabled = this.result === "Negative"
      }
    }

    // Once the summary is on the table, clear what floats in front of it.
    const recede = summaryUp && this.isFinished && since > MESSAGE_SECONDS
    this.tag.enabled = !recede
    this.dial.enabled = !recede
    if (recede) {
      card.enabled = false
      this.notice.getSceneObject().enabled = false
    }
  }

  private setState(state: CassetteState): void {
    this.state = state
    this.stateTime = getTime()
  }

  private showMessage(text: string, color: vec4, width: number, height: number): void {
    this.message.text = text
    this.message.textFill.color = color
    this.messagePlate.size = new vec2(width + (text.length > 40 ? 0 : 6), height)
    this.message.getSceneObject().getParent().enabled = true
  }

  private dim(alpha: number): void {
    this.lineFade = alpha
    this.bodyMaterials.forEach((entry) => {
      entry.material.mainPass.baseColor = withAlpha(entry.color, alpha)
    })
  }
}
