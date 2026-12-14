// Import Internal Dependencies
import type { ComponentClass } from "../../types.ts";
import {
  getBehaviorMetadata,
  getOrCreateBehaviorMetadata
} from "./BehaviorMetadata.ts";

export interface BehaviorClassDecorator {
  (target: ComponentClass): void;
  (value: ComponentClass, context: ClassDecoratorContext): void;
}

export function EditorPreview(): BehaviorClassDecorator {
  return function fn(
    target: ComponentClass,
    context?: ClassDecoratorContext
  ): void {
    const holder = context === undefined ? target.prototype : context.metadata;
    getOrCreateBehaviorMetadata(holder).editorPreview = true;
  };
}

export function isEditorPreview(
  behavior: ComponentClass
): boolean {
  return getBehaviorMetadata(behavior.prototype)?.editorPreview === true;
}
