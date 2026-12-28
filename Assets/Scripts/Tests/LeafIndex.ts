import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {Stage1PrickScenario} from "./Stage1PrickScenario"
import {Stage1SceneScenario} from "./Stage1SceneScenario"
import {Stage1SharpsScenario} from "./Stage1SharpsScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenarios: ScenarioMetadata[] = [
    {id: "stage1_scene", typename: Stage1SceneScenario.getTypeName()},
    {id: "stage1_prick", typename: Stage1PrickScenario.getTypeName()},
    {id: "stage1_sharps", typename: Stage1SharpsScenario.getTypeName()}
  ]
}
