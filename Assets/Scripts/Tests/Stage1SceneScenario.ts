import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName} from "Leaf.lspkg/Utils/common/Utils"
import {GameScenario} from "./GameScenario"

@component
export class Stage1SceneScenario extends GameScenario {
  async run(): Promise<void> {
    await this.setUp()
    const objects = [
      "PatientTray",
      "PracticeHand",
      "LancetModel",
      "Dropper",
      "BufferBottle",
      "GameCassette",
      "SharpsBin",
      "PositiveTray",
      "NegativeTray",
      "InvalidBin"
    ]
    objects.forEach((name) => expect(findSceneObjectByName(name) !== undefined, `${name} is on the table`).toBe(true))
    expect(this.game.patientCardVisible, "patient card").toBe(true)
    expect(this.game.handVisible, "practice hand").toBe(true)
    expect(this.sees("Amara  ·  Fever"), "name and complaint").toBe(true)
    expect(this.sees("not for diagnosis"), "labelled as training").toBe(true)
    expect(this.sees("compressed timers"), "compressed timers label").toBe(true)
    expect(this.game.instructionText).toBe("Pick up the lancet and touch the fingertip.")
    expect(this.game.bloodVisible, "no blood before the prick").toBe(false)
  }
}
