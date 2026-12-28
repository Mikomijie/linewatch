import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {Cassette} from "../Cassette"
import {LineWatchScenario} from "./LineWatchScenario"

@component
export class PlaceAndStartScenario extends LineWatchScenario {
  async run(): Promise<void> {
    await this.setUp()
    for (let i = 1; i <= 3; i++) {
      await this.pinch("AddTestButton")
      expect(this.lens.cassettes.length).toBe(i)
      expect(this.sees(`Patient ${i}`), `Patient ${i} label`).toBe(true)
      expect(this.cassette(i).state).toBe("placed")
      expect(findSceneObjectByName(`Cassette${i}`).isEnabledInHierarchy).toBe(true)
    }
    const addGone = findInteractableByName("AddTestButton", undefined, true) === undefined
    expect(addGone, "add button hides, so no more than three tests").toBe(true)

    const spots = this.lens.cassettes.map((c) => c.root.getTransform().getWorldPosition())
    for (let a = 0; a < 3; a++) {
      for (let b = a + 1; b < 3; b++) {
        expect(spots[a].distance(spots[b]), "spots are about 20 cm apart").toBeWithinRange(19, 42)
      }
    }
    expect(spots[1].z, "middle spot is farthest: an arc").toBeLessThan(spots[0].z)

    // Start one at a time and check the others are untouched.
    await this.pinch("Cassette1")
    expect(this.cassette(1).state).toBe("counting")
    expect(this.cassette(2).state).toBe("placed")
    await sleep(1500)
    await this.pinch("Cassette2")
    await sleep(1500)
    await this.pinch("Cassette3")
    const left = this.lens.cassettes.map((c) => c.remaining)
    expect(left[1] - left[0], "timer 2 started later than timer 1").toBeGreaterThan(1)
    expect(left[2] - left[1], "timer 3 started later than timer 2").toBeGreaterThan(1)
    await sleep(1000)
    this.lens.cassettes.forEach((c, i) => expect(c.remaining, `timer ${i + 1} keeps running`).toBeLessThan(left[i] - 0.8))
  }
}
