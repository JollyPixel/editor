// Import Internal Dependencies
import { FieldEdit } from "./changes/FieldEdit.ts";
import type {
  SceneTransformField,
  SceneTransformJSON,
  SceneTransformPatch,
  Vector3JSON
} from "./types.ts";

// CONSTANTS
const kIdentity: Readonly<Record<SceneTransformField, Readonly<Vector3JSON>>> = {
  position: { x: 0, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 }
};

export class SceneTransform {
  static readonly FIELDS: readonly SceneTransformField[] = [
    "position",
    "rotation",
    "scale"
  ];

  static create(
    fields: Partial<SceneTransformJSON> = {}
  ): SceneTransformJSON {
    return {
      position: { ...fields.position ?? kIdentity.position },
      rotation: { ...fields.rotation ?? kIdentity.rotation },
      scale: { ...fields.scale ?? kIdentity.scale }
    };
  }

  static compact(
    transform: SceneTransformJSON
  ): Partial<SceneTransformJSON> {
    return Object.fromEntries(
      SceneTransform.FIELDS
        .filter((field) => !SceneTransform.#sameVector(transform[field], kIdentity[field]))
        .map((field) => [field, { ...transform[field] }])
    );
  }

  static patch(
    transform: SceneTransformPatch
  ): FieldEdit<SceneTransformJSON> {
    return new FieldEdit<SceneTransformJSON>(transform);
  }

  static #sameVector(
    left: Vector3JSON,
    right: Vector3JSON
  ): boolean {
    return left.x === right.x &&
      left.y === right.y &&
      left.z === right.z;
  }
}
