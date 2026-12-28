import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {LineWatchScenario} from "./LineWatchScenario"

@component
export class ReadyFlowScenario extends LineWatchScenario {
  async run(): Promise<void> {
    await this.setUp()
    await this.placeAndStart(3)
    // Go by the first test's own clock: a fixed sleep drifts when pinches run slow.
    print(`[LineWatchTest] seconds left on test 1 after three starts: ${this.cassette(1).remaining.toFixed(1)}`)
    await waitUntil(() => this.cassette(1).remaining <= 3, 16000, () => "3 s before ready")
    expect(this.cassette(1).state, "still counting").toBe("counting")
    expect(this.lens.resultButtonsVisible, "nothing to read before 15 s").toBe(false)

    await waitUntil(() => this.lens.cassettes.every((c) => c.isReadable), 8000, () => "all ready")
    await sleep(100)
    expect(this.lens.soundLog.indexOf("ready") >= 0, "chime played").toBe(true)
    expect(this.cassette(3).ringColor.g, "ring turned teal").toBeGreaterThan(0.6)
    expect(this.cassette(3).ringColor.r).toBeLessThan(0.2)
    expect(this.lens.resultButtonsVisible).toBe(true)
    for (const name of ["PositiveButton", "NegativeButton", "InvalidButton"]) {
      expect(findSceneObjectByName(name).isEnabledInHierarchy, name).toBe(true)
    }
    expect(this.sees("even faint = positive."), "guidance line").toBe(true)
    await sleep(1200)
    expect(this.lens.cassettes.filter((c) => c.showsAlsoReady).length, "others say also ready").toBe(2)

    const first = this.lens.focusedPatient
    await this.pinch("PositiveButton")
    expect(this.cassette(first).result).toBe("Positive")
    expect(this.cassette(first).visibleMessage.indexOf("Refer for ACT treatment") >= 0, "referral card").toBe(true)

    await waitUntil(() => this.lens.focusedPatient > 0, 2000, () => "next test takes focus")
    const second = this.lens.focusedPatient
    await this.pinch("NegativeButton")
    expect(this.cassette(second).result).toBe("Negative")
    expect(this.cassette(second).visibleMessage.indexOf("No parasite detected") >= 0).toBe(true)

    await waitUntil(() => this.lens.focusedPatient > 0, 2000, () => "last test takes focus")
    const third = this.lens.focusedPatient
    await this.pinch("InvalidButton")
    expect(this.cassette(third).result).toBe("Invalid")
    expect(this.cassette(third).visibleMessage.indexOf("Control line absent") >= 0, "retest message").toBe(true)

    await sleep(1600)
    expect(this.cassette(second).showsCheckmark, "negative shows a checkmark").toBe(true)
    expect(this.cassette(first).showsCheckmark).toBe(false)
    expect(this.lens.resultButtonsVisible, "buttons gone once all logged").toBe(false)
    await sleep(3000)
    expect(this.cassette(first).visibleMessage, "referral card clears after 4 s").toBe("")
  }
}
