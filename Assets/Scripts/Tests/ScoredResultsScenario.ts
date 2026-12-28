import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {LineWatchScenario} from "./LineWatchScenario"

/** Lines develop to a pre-set truth, and the summary scores the worker's readings against it. */
@component
export class ScoredResultsScenario extends LineWatchScenario {
  async run(): Promise<void> {
    await this.setUp()
    await this.placeAndStart(3)
    this.lens.cassettes.forEach((c) => {
      expect(c.controlLineStrength, "no lines yet").toBe(0)
      expect(c.testLineStrength).toBe(0)
    })
    await sleep(7000)
    expect(this.cassette(1).controlLineStrength, "lines appear gradually").toBeWithinRange(0.05, 0.95)

    await waitUntil(() => this.lens.cassettes.every((c) => c.isReadable), 15000, () => "all ready")
    await sleep(200)
    for (let i = 1; i <= 3; i++) {
      expect(this.cassette(i).controlLineStrength, `control line ${i}`).toBeGreaterThan(0.95)
    }
    expect(this.cassette(1).testLineStrength, "clear positive").toBeGreaterThan(0.95)
    expect(this.cassette(2).testLineStrength, "faint positive").toBeWithinRange(0.1, 0.4)
    expect(this.cassette(3).testLineStrength, "negative has no test line").toBe(0)
    expect(this.sees("SIMULATED"), "lines are labelled simulated").toBe(true)

    // Patient 2's faint line is deliberately misread.
    const answers = ["Positive", "Negative", "Negative"]
    for (let i = 0; i < 3; i++) {
      await waitUntil(() => this.lens.focusedPatient > 0 && this.lens.resultButtonsVisible, 3000, () => "buttons")
      await this.pinch(`${answers[this.lens.focusedPatient - 1]}Button`)
    }

    await waitUntil(() => this.lens.summaryVisible, 3000, () => "summary")
    const text = this.lens.summaryContents
    print(`[LineWatchTest] summary:\n${text}`)
    for (const part of [
      "Patient 1: Clear positive — logged Positive — CORRECT",
      "Patient 2: Faint positive — logged Negative — MISSED",
      "Remember: any visible line means positive.",
      "Patient 3: Negative — logged Negative — CORRECT",
      "2/3 correct. 1 faint positive missed."
    ]) {
      expect(text.indexOf(part) >= 0, part).toBe(true)
    }
    expect((text.match(/Remember:/g) || []).length, "a reminder only for the miss").toBe(1)
    expect(Math.abs(this.lens.summaryGap), "card stands on the table").toBeLessThan(1)

    await sleep(4500)
    this.lens.cassettes.forEach((c) => expect(c.tagVisible, "tags clear away from the summary").toBe(false))
    expect(this.sees("Demo mode")).toBe(true)
  }
}
