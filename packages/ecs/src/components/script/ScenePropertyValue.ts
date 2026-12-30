// Import Third-party Dependencies
import {
  Easing,
  type EasingJSON
} from "@jolly-pixel/math";

// Import Internal Dependencies
import type {
  ColorJSON,
  JSONValue
} from "../../systems/scene/file/SceneFile.ts";
import { isHexColor } from "../../systems/scene/file/definitions/ComponentData.ts";

export type ScenePropertyJSON = {
  number: number;
  string: string;
  boolean: boolean;
  Vector2: number[];
  Vector3: number[];
  Vector4: number[];
  Color: ColorJSON;
  Easing: EasingJSON;
  "number[]": number[];
  "string[]": string[];
  "boolean[]": boolean[];
};

export type ScenePropertyType = keyof ScenePropertyJSON;

type VectorComponent = "x" | "y" | "z" | "w";
type VectorValue = Record<string, number>;

interface ScenePropertyRules<TJSON extends JSONValue, TValue> {
  createDefault(): TValue;
  parse(json: JSONValue): TValue | undefined;
  coerce(json: JSONValue): TValue | undefined;
  holds(value: unknown): value is TValue;
  toJSON(value: TValue): TJSON;
}

export class ScenePropertyKind<TJSON extends JSONValue, TValue = unknown> {
  #rules: ScenePropertyRules<TJSON, TValue>;

  constructor(
    rules: ScenePropertyRules<TJSON, TValue>
  ) {
    this.#rules = rules;
  }

  createDefault(): TValue {
    return this.#rules.createDefault();
  }

  parse(
    json: JSONValue
  ): TValue | undefined {
    return this.#rules.parse(json);
  }

  serialize(
    value: unknown
  ): TJSON | undefined {
    return this.#rules.holds(value) ? this.#rules.toJSON(value) : undefined;
  }

  convert(
    json: JSONValue
  ): TJSON {
    const value = json === null ?
      undefined :
      this.#rules.parse(json) ?? this.#rules.coerce(json);

    return this.#rules.toJSON(value ?? this.#rules.createDefault());
  }
}

// CONSTANTS
const kVectorTypes: Readonly<Record<number, ScenePropertyType>> = {
  2: "Vector2",
  3: "Vector3",
  4: "Vector4"
};

export const SCENE_PROPERTY_KINDS: {
  readonly [T in ScenePropertyType]: ScenePropertyKind<ScenePropertyJSON[T]>;
} = {
  number: scalarKind(isNumber, 0, (json) => (
    typeof json === "boolean" ? Number(json) : readNumbers(json)[0]
  )),
  string: scalarKind(isString, "", (json) => (
    Array.isArray(json) ? json.join(", ") : String(json)
  )),
  boolean: scalarKind(isBoolean, false, isTruthyNumber),
  Vector2: vectorKind(["x", "y"]),
  Vector3: vectorKind(["x", "y", "z"]),
  Vector4: vectorKind(["x", "y", "z", "w"]),
  Color: scalarKind(isHexColor, "#000000", () => undefined),
  Easing: new ScenePropertyKind({
    createDefault: () => Easing.linear,
    parse: (json) => Easing.parse(json) ?? undefined,
    coerce: (json) => Easing.parse({ type: json }) ?? undefined,
    holds: (value) => value instanceof Easing,
    toJSON: (easing) => easing.toJSON()
  }),
  "number[]": listKind(isNumber, readNumbers),
  "string[]": listKind(isString, (json) => (
    Array.isArray(json) ?
      json.map(String) :
      String(json)
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item !== "")
  )),
  "boolean[]": listKind(isBoolean, (json) => (
    Array.isArray(json) ?
      json.map((item) => item === true) :
      [isBoolean(json) ? json : isTruthyNumber(json)]
  ))
};

export const SCENE_PROPERTY_TYPES = Object.keys(
  SCENE_PROPERTY_KINDS
) as readonly ScenePropertyType[];

export function convertSceneProperty<T extends ScenePropertyType>(
  value: JSONValue,
  type: T
): ScenePropertyJSON[T] {
  const kind: ScenePropertyKind<ScenePropertyJSON[T]> = SCENE_PROPERTY_KINDS[type];

  return kind.convert(value);
}

export function inferScenePropertyType(
  value: JSONValue
): ScenePropertyType | null {
  if (isNumber(value)) {
    return "number";
  }
  if (isBoolean(value)) {
    return "boolean";
  }
  if (isString(value)) {
    return isHexColor(value) ? "Color" : "string";
  }
  if (!Array.isArray(value)) {
    return Easing.parse(value) === null ? null : "Easing";
  }
  if (value.every(isNumber)) {
    return kVectorTypes[value.length] ?? "number[]";
  }
  if (value.every(isString)) {
    return "string[]";
  }

  return value.every(isBoolean) ? "boolean[]" : null;
}

function scalarKind<TValue extends string | number | boolean>(
  holds: (value: unknown) => value is TValue,
  initial: NoInfer<TValue>,
  coerce: (json: JSONValue) => NoInfer<TValue> | undefined
): ScenePropertyKind<TValue, TValue> {
  return new ScenePropertyKind({
    createDefault: () => initial,
    parse: (json) => (holds(json) ? json : undefined),
    coerce,
    holds,
    toJSON: (value) => value
  });
}

function listKind<TItem extends string | number | boolean>(
  isItem: (item: unknown) => item is TItem,
  coerce: (json: JSONValue) => NoInfer<TItem>[]
): ScenePropertyKind<TItem[], TItem[]> {
  function holds(
    value: unknown
  ): value is TItem[] {
    return Array.isArray(value) && value.every(isItem);
  }

  return new ScenePropertyKind({
    createDefault: () => [],
    parse: (json) => (holds(json) ? [...json] : undefined),
    coerce,
    holds,
    toJSON: (items) => [...items]
  });
}

function vectorKind(
  components: readonly VectorComponent[]
): ScenePropertyKind<number[], VectorValue> {
  function create(
    values: readonly number[]
  ): VectorValue {
    return Object.fromEntries(
      components.map((component, index) => [component, values[index] ?? 0])
    );
  }

  return new ScenePropertyKind({
    createDefault: () => create([]),
    parse: (json) => (
      Array.isArray(json) &&
      json.length === components.length &&
      json.every(isNumber) ?
        create(json) :
        undefined
    ),
    coerce: (json) => create(readNumbers(json)),
    holds: (value): value is VectorValue => (
      typeof value === "object" &&
      value !== null &&
      components.every((component) => isNumber(Reflect.get(value, component)))
    ),
    toJSON: (vector) => components.map((component) => vector[component])
  });
}

function readNumbers(
  json: JSONValue
): number[] {
  return Array.isArray(json) ?
    json.filter(isNumber) :
    [json].filter(isNumber);
}

function isTruthyNumber(
  json: JSONValue
): boolean {
  return (readNumbers(json)[0] ?? 0) !== 0;
}

function isString(
  value: unknown
): value is string {
  return typeof value === "string";
}

function isNumber(
  value: unknown
): value is number {
  return typeof value === "number";
}

function isBoolean(
  value: unknown
): value is boolean {
  return typeof value === "boolean";
}
