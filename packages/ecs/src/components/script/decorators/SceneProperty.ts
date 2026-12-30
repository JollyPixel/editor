// Import Internal Dependencies
import { AssetProperty } from "../properties/AssetProperty.ts";
import type { BehaviorProperty } from "../properties/BehaviorProperty.ts";
import { ReferenceProperty } from "../properties/ReferenceProperty.ts";
import { ValueProperty } from "../properties/ValueProperty.ts";
import {
  isAssetPropertyType,
  type BehaviorPropertyType
} from "../ScenePropertyValue.ts";
import {
  declareMember,
  type BehaviorFieldDecorator,
  type BehaviorKey
} from "./BehaviorMetadata.ts";

interface PropertyText {
  label?: string;
  description?: string;
}

interface PointPropertyOptions extends PropertyText {
  type: "Vector3";
  gizmo?: "point";
}

interface PlainPropertyOptions extends PropertyText {
  type: BehaviorPropertyType;
  gizmo?: never;
}

export type ScenePropertyOptions = PointPropertyOptions | PlainPropertyOptions;

export function SceneProperty(
  options: ScenePropertyOptions
): BehaviorFieldDecorator {
  const { type } = options;
  let property: BehaviorProperty;
  if (ReferenceProperty.isType(type)) {
    property = new ReferenceProperty(type);
  }
  else if (isAssetPropertyType(type)) {
    property = new AssetProperty(type);
  }
  else {
    property = new ValueProperty(type);
  }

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
      property,
      label,
      description
    });
  };
}
