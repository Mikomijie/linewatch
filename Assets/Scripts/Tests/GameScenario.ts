import {LeafHandInteractor} from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {findSceneObjectByName, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {MalariaGame} from "../Game/MalariaGame"

/** Shared steps for the training game. Run each scenario from a freshly reset preview. */
export abstract class GameScenario extends Scenario {
  protected game: MalariaGame

  protected async setUp(): Promise<void> {
    this.game = findSceneObjectByName("Game").getComponent(MalariaGame.getTypeName()) as MalariaGame
    await waitUntil(() => this.game.step === "prick", 10000, () => "the patient has arrived")
  }

  /**
   * A simulated hand drags the lancet until it is over `spot` (table space), then lets go.
   * The drag is steered every frame by where the lancet actually is.
   */
  protected async carryLancet(spot: vec3, until?: () => boolean): Promise<void> {
    const hand = LeafHandInteractor.get("right")
    const step = new vec3(0, 0, 0)
    let finished = false
    let pickedUp = false
    const limit = (v: number) => Math.max(-0.8, Math.min(0.8, v))
    const steer = () => {
      pickedUp = pickedUp || this.game.lancetHeld
      const arrived = until !== undefined && until()
      const error = spot.sub(this.game.lancetPosition)
      // A drag only starts once the hand has moved, so never begin from a standstill.
      step.x = arrived ? 0 : limit(error.x * 0.12)
      step.z = arrived ? 0 : limit(error.z * 0.12)
      return finished
    }
    steer()
    const drag = hand.drag(findInteractableByName("Lancet", undefined, true)!, step, 3500).then(() => {
      finished = true
    })
    await Promise.all([drag, waitUntil(steer, 15000, () => "the drag finished")])
    expect(pickedUp, "the hand picked up the lancet").toBe(true)
    await waitUntil(() => !this.game.lancetHeld, 3000, () => "the hand let go")
    await sleep(600)
  }

  /** Every text the player can currently see. */
  protected sees(fragment: string): boolean {
    let found = false
    const walk = (object: SceneObject) => {
      if (!object.enabled) return
      const text = object.getComponent("Component.Text") as Text
      if (text && text.text.indexOf(fragment) >= 0) found = true
      object.children.forEach(walk)
    }
    walk(findSceneObjectByName("Game"))
    return found
  }
}
