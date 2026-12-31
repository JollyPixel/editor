// Import Internal Dependencies
import type {
  WorldDefaultContext
} from "../../systems/World.ts";
import {
  type Actor,
  ActorComponent
} from "../../actor/index.ts";
import { lifecycleOf } from "../../actor/ActorComponent.ts";
import { BehaviorWiring } from "./BehaviorWiring.ts";

export interface BehaviorOptions {
  /**
   * Field values assigned once field initializers have run, before the
   * `@SceneProperty` defaults resolve.
   */
  properties?: Readonly<Record<string, unknown>>;
  previewing?: boolean;
}

export class Behavior<
  TContext = WorldDefaultContext
> extends ActorComponent<TContext> {
  #previewing: boolean;

  constructor(
    actor: Actor<TContext>,
    options: BehaviorOptions = {}
  ) {
    super({
      actor,
      typeName: "ScriptBehavior"
    });
    this.#previewing = options.previewing ?? false;
    lifecycleOf(this).wire(new BehaviorWiring(this, options.properties));
  }

  get previewing(): boolean {
    return this.#previewing;
  }
}
