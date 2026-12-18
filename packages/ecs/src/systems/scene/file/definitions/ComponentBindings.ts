// Import Internal Dependencies
import type { ActorComponent } from "../../../../actor/ActorComponent.ts";
import type { SceneComponentFile } from "../SceneFile.ts";
import {
  providesScalarField,
  type ScalarFieldOutput,
  type ScalarFieldReader
} from "./ScalarField.ts";

export interface ComponentLookup {
  component(
    id: string
  ): ActorComponent<any> | null;
}

export class ComponentBindings implements ScalarFieldReader {
  static readonly NONE = new ComponentBindings(undefined, {
    component: () => null
  });

  #bindings: NonNullable<SceneComponentFile["bindings"]>;
  #components: ComponentLookup;

  constructor(
    bindings: SceneComponentFile["bindings"],
    components: ComponentLookup
  ) {
    this.#bindings = bindings ?? {};
    this.#components = components;
  }

  field(
    name: string
  ): ScalarFieldOutput | null {
    const binding = Object.hasOwn(this.#bindings, name) ? this.#bindings[name] : null;
    if (binding === null) {
      return null;
    }

    const source = this.#components.component(binding.component);

    return source === null || !providesScalarField(source) ? null : {
      source,
      output: binding.output
    };
  }
}
