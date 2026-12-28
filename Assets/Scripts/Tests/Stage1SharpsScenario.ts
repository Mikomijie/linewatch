import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {GameScenario} from "./GameScenario"

@component
export class Stage1SharpsScenario extends GameScenario {
  async run(): Promise<void> {
    await this.setUp()
    await this.carryLancet(this.game.prickSpot, () => this.game.lancetState === "used")
    await waitUntil(() => this.game.bloodVisible, 3000, () => "a drop of blood appeared")

    // Dropped away from the bin: it stays out, with a nudge.
    await this.carryLancet(new vec3(4, 0, 9))
    expect(this.game.lancetState, "not disposed off the bin").toBe("used")
    expect(this.game.soundLog.indexOf("nudge") >= 0, "nudge sound").toBe(true)

    await this.carryLancet(this.game.sharpsSpot)
    await waitUntil(() => this.game.step === "stageComplete", 4000, () => "lancet in the sharps bin")
    expect(this.game.lancetState).toBe("disposed")
    expect(this.game.soundLog.indexOf("sharps") >= 0, "bin sound").toBe(true)
    expect(this.sees("Stage 1 complete"), "completion message").toBe(true)
  }
}
