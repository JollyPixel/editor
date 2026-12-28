// Import Internal Dependencies
import type { ComponentClass } from "../../types.ts";
import {
  getOrCreateBehaviorMetadata,
  type BehaviorClassDecorator
} from "./BehaviorMetadata.ts";

export function Requires(
  ...componentClasses: ComponentClass[]
): BehaviorClassDecorator {
  return function fn(
    target: ComponentClass,
    context?: ClassDecoratorContext
  ): void {
    const holder = context === undefined ? target.prototype : context.metadata;
    const { requirements } = getOrCreateBehaviorMetadata(holder);
    for (const componentClass of componentClasses) {
      requirements.add(componentClass);
    }
  };
}
