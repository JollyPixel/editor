// Import Third-party Dependencies
import type { InputListenerType } from "@jolly-pixel/controls";

// Import Internal Dependencies
import type { ComponentClass } from "../../types.ts";
import type { BehaviorProperty } from "../properties/BehaviorProperty.ts";
import type { BehaviorPropertyType } from "../ScenePropertyValue.ts";

export type BehaviorKey = string | symbol;

export type BehaviorPropertyMetadata = {
  type: BehaviorPropertyType;
  property: BehaviorProperty;
  label: string;
  description: string;
};

export type InputListenerDevice = InputListenerType extends `${infer TDevice}.${string}`
  ? TDevice
  : never;

export type BehaviorInputListenerMetadata = {
  device: InputListenerDevice;
  event: string;
  methodName: BehaviorKey;
};

export type BehaviorMetadata = {
  properties: Map<BehaviorKey, BehaviorPropertyMetadata>;
  components: Map<BehaviorKey, ComponentClass>;
  requirements: Set<ComponentClass>;
  inputListeners: BehaviorInputListenerMetadata[];
  editorPreview: boolean;
};

export type BehaviorDecoratorContext =
  | ClassFieldDecoratorContext
  | ClassMethodDecoratorContext;

export interface BehaviorFieldDecorator {
  (target: object, propertyName: BehaviorKey): void;
  (value: undefined, context: ClassFieldDecoratorContext): void;
}

export interface BehaviorClassDecorator {
  (target: ComponentClass): void;
  (value: ComponentClass, context: ClassDecoratorContext): void;
}

export interface DeclaredMember {
  metadata: BehaviorMetadata;
  name: BehaviorKey;
}

export const BehaviorMetadataKey = Symbol.for("BehaviorMetadata");

// CONSTANTS
const kSymbolMetadata = installSymbolMetadata();

export function getBehaviorMetadata(
  object: object
): BehaviorMetadata | undefined {
  return Reflect.get(object, BehaviorMetadataKey) ??
    Reflect.get(object.constructor, kSymbolMetadata)?.[BehaviorMetadataKey];
}

export function declareMember(
  target: object | undefined,
  key: BehaviorKey | BehaviorDecoratorContext
): DeclaredMember {
  const holder = typeof key === "object" ? key.metadata : target;
  if (holder === undefined) {
    throw new TypeError("A behavior decorator must decorate a class member.");
  }

  return {
    metadata: getOrCreateBehaviorMetadata(holder),
    name: typeof key === "object" ? key.name : key
  };
}

export function getOrCreateBehaviorMetadata(
  object: object
): BehaviorMetadata {
  const current: BehaviorMetadata | undefined = Reflect.get(
    object,
    BehaviorMetadataKey
  );
  if (current !== undefined && Object.hasOwn(object, BehaviorMetadataKey)) {
    return current;
  }

  const metadata: BehaviorMetadata = {
    properties: new Map(current?.properties),
    components: new Map(current?.components),
    requirements: new Set(current?.requirements),
    inputListeners: [...current?.inputListeners ?? []],
    editorPreview: current?.editorPreview ?? false
  };
  Object.defineProperty(object, BehaviorMetadataKey, {
    value: metadata
  });

  return metadata;
}

function installSymbolMetadata(): symbol {
  const native: unknown = Reflect.get(Symbol, "metadata");
  if (typeof native === "symbol") {
    return native;
  }

  const metadata = Symbol.for("Symbol.metadata");
  Reflect.defineProperty(Symbol, "metadata", {
    value: metadata
  });

  return metadata;
}
