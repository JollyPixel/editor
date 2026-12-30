// Import Internal Dependencies
import type { JSONValue } from "../../../systems/scene/file/SceneFile.ts";
import {
  SCENE_PROPERTY_KINDS,
  type ScenePropertyKind,
  type ScenePropertyType
} from "../ScenePropertyValue.ts";
import type {
  BehaviorProperty,
  PropertySources
} from "./BehaviorProperty.ts";

export class ValueProperty implements BehaviorProperty {
  readonly #kind: ScenePropertyKind<JSONValue>;

  constructor(
    type: ScenePropertyType
  ) {
    this.#kind = SCENE_PROPERTY_KINDS[type];
  }

  read(
    { stored }: Pick<PropertySources, "stored">
  ): unknown {
    return stored === undefined ? undefined : this.#kind.parse(stored);
  }

  resolve(
    value: unknown
  ): unknown {
    return value ?? this.#kind.createDefault();
  }

  capture(
    value: unknown
  ): JSONValue | undefined {
    return this.#kind.serialize(value);
  }
}
