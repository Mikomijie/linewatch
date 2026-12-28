import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {LineWatchScenario} from "./LineWatchScenario"

@component
export class SummaryScenario extends LineWatchScenario {
  async run(): Promise<void> {
    await this.setUp()
    expect(this.sees("Demo mode"), "demo label at start").toBe(true)
    await this.placeAndStart(2)
    await this.pinch("AddTestButton")
    await this.pinch("Cassette1") // one early read, to be counted
    await this.pinch("Cassette3")

    await waitUntil(() => this.lens.resultButtonsVisible, 20000, () => "buttons")
    expect(this.sees("Demo mode")).toBe(true)
    await this.pinch("PositiveButton")
    await waitUntil(() => this.lens.resultButtonsVisible, 3000, () => "second buttons")
    await this.pinch("NegativeButton")
    expect(this.lens.summaryVisible, "not until every test is finished").toBe(false)

    // The third is left unread until it expires.
    await waitUntil(() => this.lens.summaryVisible, 15000, () => "summary")
    const text = this.lens.summaryContents
    print(`[LineWatchTest] summary:\n${text}`)
    for (const part of ["Patient 1", "Patient 2", "Patient 3", "logged Positive", "logged Negative", "Expired, not read", "/3 correct.", "1 expired unread."]) {
      expect(text.indexOf(part) >= 0, `summary lists ${part}`).toBe(true)
    }
    expect((text.match(/\d\d:\d\d:\d\d/g) || []).length, "three timestamps").toBe(3)
    expect(text.indexOf("Early reads blocked: 1") >= 0).toBe(true)
    expect(this.sees("Demo mode"), "demo label at end").toBe(true)
  }
}
