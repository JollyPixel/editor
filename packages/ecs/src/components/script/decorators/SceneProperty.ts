// Import Internal Dependencies
import type { BehaviorPropertyType } from "../ScenePropertyValue.ts";
import {
  declareMember,
  type BehaviorFieldDecorator,
  type BehaviorKey
} from "./BehaviorMetadata.ts";

export interface ScenePropertyOptions {
  type: BehaviorPropertyType;
  label?: string;
  description?: string;
}

export function SceneProperty(
  options: ScenePropertyOptions
): BehaviorFieldDecorator {
  const { type } = options;

  return function fn(
    target: object | undefined,
    key: BehaviorKey | ClassFieldDecoratorContext
  ): void {
    const { metadata, name } = declareMember(target, key);
    const {
      label = name.toString(),
      description = ""
    } = options;

    metadata.properties.set(name, {
      type,
      label,
      description
    });
  };
}
