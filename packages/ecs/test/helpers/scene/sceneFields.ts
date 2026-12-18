// Import Internal Dependencies
import { Actor } from "../../../src/actor/Actor.ts";
import { ActorComponent } from "../../../src/actor/ActorComponent.ts";
import type {
  ComponentDefinition,
  ScalarField
} from "../../../src/systems/scene/file/index.ts";

export class HeightsComponent extends ActorComponent {
  readonly fieldOutputs = {
    slice: "Slice"
  };

  constructor(
    actor: Actor
  ) {
    super({ actor, typeName: "Heights" });
  }

  fieldAt(): ScalarField | null {
    return null;
  }
}

export const HEIGHTS_DEFINITION: ComponentDefinition<null, HeightsComponent> = {
  type: "Heights",
  parse: () => null,
  create: (actor) => actor.addComponentAndGet(HeightsComponent)
};
