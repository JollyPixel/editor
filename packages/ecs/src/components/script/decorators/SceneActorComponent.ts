// Import Internal Dependencies
import type { ComponentClass } from "../../types.ts";
import {
  declareMember,
  type BehaviorFieldDecorator,
  type BehaviorKey
} from "./BehaviorMetadata.ts";

export function SceneActorComponent(
  classObject: ComponentClass
): BehaviorFieldDecorator {
  return function fn(
    target: object | undefined,
    key: BehaviorKey | ClassFieldDecoratorContext
  ): void {
    const { metadata, name } = declareMember(target, key);
    metadata.components.set(name, classObject);
  };
}
