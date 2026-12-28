import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {Cassette, formatRemaining, Result, TILT, Timing} from "./Cassette"
import {COLORS, label, node, outline, plate, withAlpha} from "./LineWatchVisuals"

const DEMO_TIMING: Timing = {readyAt: 15, expiringAt: 20, expiredAt: 25}
const REAL_TIMING: Timing = {readyAt: 900, expiringAt: 1080, expiredAt: 1200}
const MAX_TESTS = 3
const GUIDANCE = "Control line + any test line,\neven faint = positive."

interface PillButton {
  root: SceneObject
  face: RoundedRectangle
  text: Text
}

/**
 * LineWatch: training and QA aid for malaria RDT timing. It does not read test lines
 * or diagnose; the health worker chooses every result.
 */
@component
export class LineWatch extends BaseScriptComponent {
  @input camera: SceneObject
  @input unlit: Material
  @input tableAnchor: SceneObject
  @input addAnchor: SceneObject
  @input slot1: SceneObject
  @input slot2: SceneObject
  @input slot3: SceneObject
  @input statusAnchor: SceneObject
  @input demoAnchor: SceneObject
  @input summaryAnchor: SceneObject
  @input readyChime: AudioTrackAsset
  @input expiredChime: AudioTrackAsset
  @input
  @hint("15 / 25 second timers. Off uses the real 15 / 20 minute times.")
  demoMode: boolean = true

  readonly cassettes: Cassette[] = []
  earlyReadsBlocked = 0
  /** Every chime played, in order. */
  readonly soundLog: string[] = []

  private timing: Timing
  private focused: Cassette | null = null
  private results: SceneObject
  private addButton: PillButton
  private statusText: Text
  private statusRule: RoundedRectangle
  private summary: SceneObject
  private summaryText: Text
  private summaryBack: RoundedRectangle
  private summaryHeight = 15
  private readyAudio: AudioComponent
  private expiredAudio: AudioComponent
  private statusMessage = ""
  private statusMessageUntil = 0
  private timersUntil = 0
  private secondChimeAt = -1
  private buttonHovers = 0

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => this.build())
  }

  get focusedPatient(): number {
    return this.focused ? this.focused.patient : 0
  }

  get resultButtonsVisible(): boolean {
    return !!this.results && this.results.isEnabledInHierarchy
  }

  get statusLine(): string {
    return this.statusText.text
  }

  get summaryVisible(): boolean {
    return this.summary.isEnabledInHierarchy
  }

  get summaryContents(): string {
    return this.summaryText.text
  }

  /** Height of the summary card's lower edge above the table top, in cm. */
  get summaryGap(): number {
    const card = this.summary.getTransform()
    const bottom = card.getWorldPosition().sub(card.up.uniformScale(this.summaryHeight / 2))
    return bottom.y - this.tableAnchor.getTransform().getWorldPosition().y
  }

  private build() {
    this.timing = this.demoMode ? DEMO_TIMING : REAL_TIMING
    this.readyAudio = this.makeAudio(this.readyChime)
    this.expiredAudio = this.makeAudio(this.expiredChime)
    this.buildTable()
    this.buildStatusLine()
    this.buildResults()
    this.buildSummary()

    this.addButton = this.pill("AddTestButton", this.addAnchor, "+  Add test", new vec2(15, 5), COLORS.teal, COLORS.ink, 52, () =>
      this.addTest()
    )
    this.createEvent("UpdateEvent").bind(() => this.update())
    print("[LineWatch] ready")
  }

  private makeAudio(track: AudioTrackAsset): AudioComponent {
    const audio = this.getSceneObject().createComponent("Component.AudioComponent") as AudioComponent
    audio.audioTrack = track
    return audio
  }

  private buildTable() {
    const flat = node("TableTop", this.tableAnchor, vec3.zero(), -90)
    const top = plate("Surface", flat, new vec2(76, 50), withAlpha(COLORS.panel, 0.35), 2)
    outline(top, withAlpha(COLORS.teal, 0.45), 0.25)
    label("StandInNote", flat, "Practice table · virtual cassettes", 26, COLORS.grey, new vec3(-24, -21, 0.2))
    if (this.demoMode) {
      const demo = node("DemoFlat", this.demoAnchor, vec3.zero(), -90)
      label("DemoModeLabel", demo, "Demo mode: timers compressed", 34, COLORS.grey)
    }
  }

  private buildStatusLine() {
    const flat = node("StatusFlat", this.statusAnchor, vec3.zero(), -90)
    this.statusRule = plate("Rule", flat, new vec2(20, 0.15), withAlpha(COLORS.white, 0.18), 0.1)
    this.statusText = label("StatusText", flat, "", 38, COLORS.white, new vec3(0, 0, 0.1))

    const target = node("StatusLine", this.statusAnchor)
    const collider = target.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(20, 4, 4)
    collider.shape = shape
    collider.fitVisual = false
    const interactable = target.createComponent(Interactable.getTypeName()) as Interactable
    interactable.onHoverEnter.add(() => (this.statusRule.backgroundColor = COLORS.teal))
    interactable.onHoverExit.add(() => (this.statusRule.backgroundColor = withAlpha(COLORS.white, 0.18)))
    interactable.onTriggerEnd.add(() => (this.timersUntil = getTime() + 3))
  }

  /** A UIKit button (targeting and pinch) with our own high-contrast face over it. */
  private pill(
    name: string,
    parent: SceneObject,
    text: string,
    size: vec2,
    color: vec4,
    textColor: vec4,
    textSize: number,
    onPinch: () => void,
    position: vec3 = vec3.zero()
  ): PillButton {
    const root = node(name, parent, position, TILT)
    const button = root.createComponent(Button.getTypeName()) as Button
    button.setVariant({theme: "System3", shape: "Rectangle", style: "Ghost"})
    button.size = new vec3(size.x, size.y, 1)
    button.initialize()
    const face = plate("Face", root, size, color, size.y / 2, new vec3(0, 0, 0.8))
    const caption = label("Caption", root, text, textSize, textColor, new vec3(0, 0, 0.9))
    const highlight = (on: boolean) => {
      this.buttonHovers = Math.max(0, this.buttonHovers + (on ? 1 : -1))
      face.size = on ? new vec2(size.x * 1.12, size.y * 1.15) : size
    }
    button.onHoverEnter.add(() => highlight(true))
    button.onHoverExit.add(() => highlight(false))
    button.onTriggerUp.add(onPinch)
    return {root, face, text: caption}
  }

  private buildResults() {
    this.results = node("Results", this.getSceneObject())
    const size = new vec2(8, 3)
    // 4 cm apart measured along the tilted face, so neighbours keep a 1 cm gap as the worker sees them.
    const lean = (-TILT * Math.PI) / 180
    const stack: [Result, vec4, number][] = [
      ["Positive", COLORS.teal, 2],
      ["Negative", COLORS.white, 1],
      ["Invalid", COLORS.amber, 0]
    ]
    stack.forEach(([result, color, step]) => {
      const textColor = result === "Positive" ? COLORS.white : COLORS.ink
      const place = new vec3(11.5, 2.5 + step * 4 * Math.cos(lean), -step * 4 * Math.sin(lean))
      this.pill(`${result}Button`, this.results, result, size, color, textColor, 40, () => this.log(result), place)
    })

    const guide = node("Guidance", this.results, new vec3(14, 15.5, -7), TILT)
    plate("Back", guide, new vec2(17, 4), withAlpha(COLORS.panel, 0.96), 0.6)
    label("GuidanceText", guide, GUIDANCE, 30, COLORS.white, new vec3(0, 0, 0.1))
    this.buildReference()
    this.results.enabled = false
  }

  /** Line drawings only: clear positive, faint positive, negative. */
  private buildReference() {
    const card = node("Reference", this.results, new vec3(0, 1.5, 9), -55)
    plate("Back", card, new vec2(9.6, 5.2), withAlpha(COLORS.panel, 0.96), 0.5)
    const examples: [string, string, number][] = [
      ["Clear", "Positive", 1],
      ["Faint", "Positive", 0.4],
      ["No line", "Negative", 0]
    ]
    examples.forEach(([top, bottom, strength], i) => {
      const column = node(`Example${i}`, card, new vec3((i - 1) * 3.1, 0, 0.1))
      label("Top", column, top, 18, COLORS.white, new vec3(0, 2, 0))
      plate("Window", column, new vec2(2, 2.6), COLORS.white, 0.2, new vec3(0, 0.35, 0))
      plate("ControlLine", column, new vec2(1.6, 0.3), COLORS.ink, 0.05, new vec3(0, 0.95, 0.05))
      if (strength > 0) {
        // Mixed towards white rather than made see-through, so "faint" really looks faint.
        const mix = (from: number, to: number) => from + (to - from) * strength * strength
        const shade = new vec4(mix(COLORS.white.r, COLORS.ink.r), mix(COLORS.white.g, COLORS.ink.g), mix(COLORS.white.b, COLORS.ink.b), 1)
        plate("TestLine", column, new vec2(1.6, 0.3), shade, 0.05, new vec3(0, -0.2, 0.05))
      }
      label("Bottom", column, bottom, 18, COLORS.white, new vec3(0, -1.75, 0))
    })
  }

  private buildSummary() {
    this.summary = node("SummaryCard", this.summaryAnchor)
    this.summaryBack = plate("Back", this.summary, new vec2(48, this.summaryHeight), withAlpha(COLORS.panel, 0.97), 1.2)
    outline(this.summaryBack, COLORS.teal, 0.25)
    this.summaryText = label("SummaryText", this.summary, "", 36, COLORS.white, new vec3(0, 0, 0.1))
    this.summary.enabled = false
  }

  private addTest() {
    if (this.cassettes.length >= MAX_TESTS) return
    const slots = [this.slot1, this.slot2, this.slot3]
    const index = this.cassettes.length
    this.cassettes.push(new Cassette(index + 1, slots[index], this.unlit, this.timing, (c) => this.pinch(c)))
    if (this.cassettes.length === MAX_TESTS) {
      this.addButton.root.enabled = false
      const demo = this.demoAnchor.getTransform()
      demo.setLocalPosition(demo.getLocalPosition().add(new vec3(0, 0, -4)))
    }
  }

  private pinch(cassette: Cassette) {
    if (cassette.state === "placed") {
      cassette.start()
    } else if (cassette.state === "counting") {
      this.earlyReadsBlocked++
      cassette.blockEarlyRead()
    }
  }

  private log(result: Result) {
    if (!this.focused || !this.focused.isReadable) return
    this.focused.logResult(result)
    this.focused = null
    this.results.enabled = false
    this.buttonHovers = 0
  }

  /** Angle in degrees between where the worker looks and a point. */
  private viewAngle(point: vec3): number {
    const transform = this.camera.getTransform()
    const toPoint = point.sub(transform.getWorldPosition()).normalize()
    const forward = transform.back.normalize()
    return (Math.acos(Math.max(-1, Math.min(1, forward.dot(toPoint)))) * 180) / Math.PI
  }

  private chooseFocus(): Cassette | null {
    const readable = this.cassettes.filter((c) => c.isReadable)
    if (readable.length === 0) return null
    // Never move the buttons out from under a hand that is aiming at them.
    if (this.focused && this.focused.isReadable && this.buttonHovers > 0) return this.focused
    const score = (c: Cassette) => {
      const transform = c.root.getTransform()
      let angle = this.viewAngle(transform.getWorldPosition())
      if (c === this.focused) {
        // Looking at its buttons still counts as looking at this test.
        const buttons = transform.getWorldPosition().add(new vec3(11.5, 5.5, -2.5))
        angle = Math.min(angle, this.viewAngle(buttons)) - 3
      }
      return angle
    }
    return readable.reduce((best, c) => (score(c) < score(best) ? c : best))
  }

  private chime(kind: "ready" | "expired") {
    this.soundLog.push(kind)
    const audio = kind === "ready" ? this.readyAudio : this.expiredAudio
    audio.play(1)
  }

  private announce(cassette: Cassette, state: string) {
    const inView = this.viewAngle(cassette.root.getTransform().getWorldPosition()) < 28
    let notice = ""
    if (state === "ready") {
      this.chime("ready")
      this.statusMessage = `${cassette.name} ready`
      this.statusMessageUntil = getTime() + 5
      notice = "Ready to read"
    } else if (state === "expiring") {
      this.chime("ready")
      this.secondChimeAt = getTime() + 0.6
      notice = "Read soon"
    } else if (state === "expired") {
      this.chime("expired")
      notice = "Expired"
    }
    if (notice && !inView) cassette.queueNotice(notice)
  }

  private updateStatus() {
    const now = getTime()
    const expiring = this.cassettes.filter((c) => c.state === "expiring")
    let text = ""
    let color = COLORS.white
    if (now < this.timersUntil) {
      const active = this.cassettes.filter((c) => c.isActive)
      text = active.length
        ? active
            .map((c) => `${c.name}: ${c.isReadable ? "ready" : formatRemaining(c.remaining)}`)
            .join("   ")
        : "No active timers"
    } else if (expiring.length) {
      text = `Patient ${expiring.map((c) => c.patient).join(", ")} — read soon`
      color = withAlpha(COLORS.amber, 0.7 + 0.3 * Math.sin(now * 6))
    } else if (now < this.statusMessageUntil) {
      text = this.statusMessage
      color = withAlpha(COLORS.white, Math.min(1, this.statusMessageUntil - now))
    }
    this.statusText.text = text
    this.statusText.textFill.color = color
    this.statusRule.getSceneObject().enabled = text === ""
  }

  private updateSummary() {
    const done = this.cassettes.length > 0 && this.cassettes.every((c) => c.isFinished)
    if (done && !this.summary.enabled) {
      const pad = (n: number) => (n < 10 ? "0" : "") + n
      const rows: string[] = []
      this.cassettes.forEach((c) => {
        const at = c.loggedAt as Date
        const time = `${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}`
        const outcome =
          c.isCorrect === null ? "Expired, not read" : `logged ${c.result} — ${c.isCorrect ? "CORRECT" : "MISSED"}`
        rows.push(`${c.name}: ${c.truthLabel} — ${outcome}   ·   ${time}`)
        if (c.reminder) rows.push(c.reminder)
      })
      const lines = [
        "Session summary · simulated tests",
        "",
        ...rows,
        "",
        this.scoreLine(),
        `Early reads blocked: ${this.earlyReadsBlocked}`
      ]
      this.summaryText.text = lines.join("\n")
      // Size the card to its text and stand its lower edge on the anchor, which sits on the table.
      this.summaryHeight = lines.length * 1.45 + 2.5
      this.summaryBack.size = new vec2(48, this.summaryHeight)
      this.summary.getTransform().setLocalPosition(new vec3(0, this.summaryHeight / 2, 0))
    }
    this.summary.enabled = done
  }

  /** e.g. "2/3 correct. 1 faint positive missed." */
  private scoreLine(): string {
    const parts = [`${this.cassettes.filter((c) => c.isCorrect === true).length}/${this.cassettes.length} correct.`]
    this.cassettes
      .filter((c) => c.isCorrect === false)
      .forEach((c) => {
        const kind = c.truthLabel.toLowerCase()
        parts.push(`1 ${kind} ${kind === "negative" ? "misread" : "missed"}.`)
      })
    const unread = this.cassettes.filter((c) => c.isCorrect === null).length
    if (unread) parts.push(`${unread} expired unread.`)
    return parts.join(" ")
  }

  private update() {
    this.cassettes.forEach((c) => {
      const changed = c.tick()
      if (changed) this.announce(c, changed)
    })
    if (this.secondChimeAt > 0 && getTime() >= this.secondChimeAt) {
      this.secondChimeAt = -1
      this.chime("ready")
    }

    const focus = this.chooseFocus()
    if (focus !== this.focused) {
      this.focused = focus
      this.buttonHovers = 0
      if (focus) {
        this.results.getTransform().setWorldPosition(focus.root.getTransform().getWorldPosition())
      }
    }
    this.results.enabled = !!focus

    this.cassettes.forEach((c) => {
      const inView = this.viewAngle(c.root.getTransform().getWorldPosition()) < 28
      c.render(c === this.focused, inView, this.summary.enabled)
    })
    this.updateStatus()
    this.updateSummary()
  }
}
