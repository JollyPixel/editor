// Import Internal Dependencies
import type { Actor } from "../../../../actor/Actor.ts";
import type { ActorComponent } from "../../../../actor/ActorComponent.ts";
import {
  BindingTarget,
  type BindingSpace
} from "../BindingTarget.ts";
import type { SceneComponentFile } from "../SceneFile.ts";
import {
  providesScalarField,
  type ScalarFieldOutput,
  type ScalarFieldReader
} from "./ScalarField.ts";

export type SceneLookup = BindingSpace<Actor<any> | null, ActorComponent<any> | null>;

export class SceneReference {
  #target: BindingTarget;
  #scene: SceneLookup;

  constructor(
    target: BindingTarget,
    scene: SceneLookup
  ) {
    this.#target = target;
    this.#scene = scene;
  }

  resolve(): Actor<any> | ActorComponent<any> | null {
    return this.#target.findIn(this.#scene);
  }
}

export class ComponentBindings implements ScalarFieldReader {
  static readonly NONE = new ComponentBindings(undefined, {
    actor: () => null,
    component: () => null
  });

  #bindings: NonNullable<SceneComponentFile["bindings"]>;
  #scene: SceneLookup;

  constructor(
    bindings: SceneComponentFile["bindings"],
    scene: SceneLookup
  ) {
    this.#bindings = bindings ?? {};
    this.#scene = scene;
  }

  reference(
    name: string
  ): SceneReference | null {
    const target = this.#find(name);

    return target === null ? null : new SceneReference(target, this.#scene);
  }

  field(
    name: string
  ): ScalarFieldOutput | null {
    const target = this.#find(name);
    if (target === null || target.output === null) {
      return null;
    }

    const source = this.#scene.component(target.id);

    return source === null || !providesScalarField(source) ? null : {
      source,
      output: target.output
    };
  }

  #find(
    name: string
  ): BindingTarget | null {
    const binding = Object.hasOwn(this.#bindings, name) ? this.#bindings[name] : null;

    return binding === null ? null : BindingTarget.from(binding);
  }
}
