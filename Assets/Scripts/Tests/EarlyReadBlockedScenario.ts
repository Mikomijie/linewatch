import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {LineWatchScenario} from "./LineWatchScenario"

@component
export class EarlyReadBlockedScenario extends LineWatchScenario {
  async run(): Promise<void> {
    await this.setUp()
    await this.placeAndStart(1)
    await sleep(2000)
    const before = this.cassette(1).remaining
    await this.pinch("Cassette1")

    expect(this.sees("Not yet — "), "early-read message").toBe(true)
    expect(this.sees("remaining.")).toBe(true)
    expect(this.cassette(1).ringColor.r, "ring is red").toBeGreaterThan(0.9)
    expect(this.cassette(1).ringColor.g, "ring is red, not amber").toBeLessThan(0.4)
    expect(this.lens.resultButtonsVisible, "no result buttons").toBe(false)
    expect(findInteractableByName("PositiveButton", undefined, true) === undefined).toBe(true)
    expect(this.lens.earlyReadsBlocked).toBe(1)
    await sleep(1500)
    expect(this.cassette(1).state, "still counting").toBe("counting")
    expect(this.cassette(1).remaining, "timer not reset").toBeLessThan(before - 1)
  }
}
