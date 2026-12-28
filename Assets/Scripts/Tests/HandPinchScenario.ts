import {LeafHandInteractor} from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {LineWatchScenario} from "./LineWatchScenario"

/** Reach check: a simulated hand pinches instead of the scripted interactor. */
@component
export class HandPinchScenario extends LineWatchScenario {
  async run(): Promise<void> {
    await this.setUp()
    const hand = LeafHandInteractor.get("right")
    for (let i = 1; i <= 3; i++) {
      await hand.trigger(findInteractableByName("AddTestButton", undefined, true)!)
      await waitUntil(() => this.lens.cassettes.length === i, 3000, () => "hand pinch placed a cassette")
      await sleep(300)
    }
    for (let i = 1; i <= 3; i++) {
      await hand.trigger(findInteractableByName(`Cassette${i}`, undefined, true)!)
      await waitUntil(() => this.cassette(i).state === "counting", 3000, () => "hand pinch started the timer")
    }

    await sleep(500)
    await hand.trigger(findInteractableByName("StatusLine", undefined, true)!)
    await waitUntil(() => this.lens.statusLine.indexOf("Patient 1: ") >= 0, 2000, () => "status shows timers")
    await sleep(3500)
    expect(this.lens.statusLine, "timers hide after 3 s").toBe("")

    // Each pill must log its own result: a neighbour must never catch the pinch.
    for (const result of ["Negative", "Positive", "Invalid"]) {
      // Log each as it comes ready; waiting for all three lets the first expire under a slow hand.
      await waitUntil(() => this.lens.resultButtonsVisible, 25000, () => `buttons for ${result}`)
      await sleep(200)
      const patient = this.lens.focusedPatient
      await hand.trigger(findInteractableByName(`${result}Button`, undefined, true)!)
      await waitUntil(() => this.cassette(patient).result !== null, 2000, () => `${result} logged`)
      expect(this.cassette(patient).result, `hand aimed at ${result}`).toBe(result)
    }
  }
}
