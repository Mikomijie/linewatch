import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {GameScenario} from "./GameScenario"

@component
export class Stage1PrickScenario extends GameScenario {
  async run(): Promise<void> {
    await this.setUp()

    // Let go halfway: the lancet glides back and nothing happens.
    const home = this.game.lancetHome
    await this.carryLancet(new vec3((home.x + this.game.prickSpot.x) / 2, 0, 9))
    await waitUntil(() => this.game.lancetPosition.distance(home) < 0.5, 3000, () => "lancet returned home")
    expect(this.game.lancetState).toBe("ready")
    expect(this.game.bloodVisible).toBe(false)

    await this.carryLancet(this.game.prickSpot, () => this.game.lancetState === "used")
    await waitUntil(() => this.game.bloodVisible, 3000, () => "a drop of blood appeared")
    expect(this.game.lancetState).toBe("used")
    expect(this.game.instructionText).toBe("Drag the used lancet into the sharps bin.")
    expect(this.game.soundLog.indexOf("grab") >= 0, "pick-up sound").toBe(true)
    expect(this.game.soundLog.indexOf("prick") >= 0, "prick sound").toBe(true)
  }
}
