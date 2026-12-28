import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {DEFAULT_EVENT_TIMEOUT_MS, findSceneObjectByName, nextFrame, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {Cassette} from "../Cassette"
import {LineWatch} from "../LineWatch"

/** Shared steps. Every check reads what the Lens is showing, not what the test did. */
export abstract class LineWatchScenario extends Scenario {
  protected lens: LineWatch
  private interactor: DefaultLeafInteractor

  protected async setUp(): Promise<void> {
    await waitUntil(() => findInteractableByName("AddTestButton", undefined, true) !== undefined, 8000)
    this.lens = findSceneObjectByName("LineWatch").getComponent(LineWatch.getTypeName()) as LineWatch
    this.interactor = new DefaultLeafInteractor()
    this.interactor.eventTimeoutMs = DEFAULT_EVENT_TIMEOUT_MS
    expect(this.lens.cassettes.length, "starts with an empty table").toBe(0)
  }

  protected async pinch(name: string): Promise<void> {
    await waitUntil(() => findInteractableByName(name, undefined, true) !== undefined, 5000, () => name)
    await this.interactor.trigger(findInteractableByName(name, undefined, true)!)
    await nextFrame()
    await nextFrame()
  }

  protected async placeAndStart(count: number): Promise<void> {
    for (let i = 1; i <= count; i++) {
      await this.pinch("AddTestButton")
    }
    for (let i = 1; i <= count; i++) {
      await this.pinch(`Cassette${i}`)
    }
  }

  protected cassette(patient: number): Cassette {
    return this.lens.cassettes[patient - 1]
  }

  /** Every text the worker can currently see. */
  protected visibleTexts(): string[] {
    const found: string[] = []
    const walk = (object: SceneObject) => {
      if (!object.enabled) return
      const text = object.getComponent("Component.Text") as Text
      if (text) found.push(text.text)
      object.children.forEach(walk)
    }
    walk(findSceneObjectByName("LineWatch"))
    return found
  }

  protected sees(fragment: string): boolean {
    return this.visibleTexts().some((t) => t.indexOf(fragment) >= 0)
  }
}
