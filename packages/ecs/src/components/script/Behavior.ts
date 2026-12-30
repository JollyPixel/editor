// Import Internal Dependencies
import type {
  WorldDefaultContext
} from "../../systems/World.ts";
import {
  type Actor,
  ActorComponent
} from "../../actor/index.ts";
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
  #initialProperties: Readonly<Record<string, unknown>> | null;
  #previewing: boolean;
  #wiring: BehaviorWiring | null = null;

  constructor(
    actor: Actor<TContext>,
    options: BehaviorOptions = {}
  ) {
    super({
      actor,
      typeName: "ScriptBehavior"
    });
    this.#initialProperties = options.properties ?? null;
    this.#previewing = options.previewing ?? false;
  }

  get previewing(): boolean {
    return this.#previewing;
  }

  bind(): void {
    if (this.#initialProperties !== null) {
      Object.assign(this, this.#initialProperties);
      this.#initialProperties = null;
    }
    this.#wiring = BehaviorWiring.for(this);
    this.#wiring?.connect();
  }

  override prepareHooks(): boolean {
    return super.prepareHooks() && (this.#wiring?.meetRequirements() ?? true);
  }
}
