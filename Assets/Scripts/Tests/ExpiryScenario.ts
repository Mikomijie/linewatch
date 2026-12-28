import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {COLORS} from "../LineWatchVisuals"
import {LineWatchScenario} from "./LineWatchScenario"

@component
export class ExpiryScenario extends LineWatchScenario {
  async run(): Promise<void> {
    await this.setUp()
    await this.placeAndStart(1)

    await waitUntil(() => this.cassette(1).state === "expiring", 25000, () => "expiring at 20 s")
    await sleep(1000)
    expect(this.sees("Read soon — expiring")).toBe(true)
    expect(this.lens.statusLine.indexOf("Patient 1 — read soon") >= 0).toBe(true)
    expect(this.lens.soundLog.join(","), "ready chime, then the same chime twice").toBe("ready,ready,ready")

    await waitUntil(() => this.cassette(1).state === "expired", 8000, () => "expired at 25 s")
    await sleep(300)
    expect(this.lens.soundLog[this.lens.soundLog.length - 1], "a different chime").toBe("expired")
    expect(this.cassette(1).ringColor.r, "ring is grey").toBeCloseTo(COLORS.grey.r, 1)
    expect(this.cassette(1).ringColor.g).toBeCloseTo(COLORS.grey.g, 1)
    expect(this.sees("Expired — result unreliable")).toBe(true)
    expect(this.lens.resultButtonsVisible, "no buttons").toBe(false)
    expect(findInteractableByName("PositiveButton", undefined, true) === undefined).toBe(true)
    expect(this.cassette(1).result, "marked Expired").toBe("Expired")
    await this.pinch("Cassette1")
    expect(this.cassette(1).result, "pinching cannot revive it").toBe("Expired")
    expect(this.lens.resultButtonsVisible).toBe(false)
  }
}
