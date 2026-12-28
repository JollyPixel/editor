// Import Third-party Dependencies
import * as z from "zod";
import type { Schema } from "@jolly-pixel/network";
import type { AssetKindDescriptor } from "@jolly-pixel/asset-server";
import type { KindPackage } from "@jolly-pixel/asset-server/node";
import type { RuntimeOptions } from "@jolly-pixel/game";

// Import Internal Dependencies
import {
  kindOptionVector2Schema,
  type KindOptionField,
  type KindOptionSection
} from "../KindOptions.ts";

// CONSTANTS
const kLabelSeparator = " › ";
const kPackageOptions = new WeakMap<KindPackage, PackageOptions>();
const kRecordSchema = z.record(z.string(), z.unknown());
const kLabelsSchema = z.record(z.string(), z.string());

type JsonSchema = z.core.JSONSchema.BaseSchema;

interface Bounds {
  min?: number;
  max?: number;
}

type FieldBase = Pick<KindOptionField, "path" | "label" | "description">;

interface PackageOptions {
  sections: readonly KindOptionSection[];
  runtimePaths: readonly (readonly string[])[];
}

function packageOptions(
  kindPackage: KindPackage
): PackageOptions {
  let options = kPackageOptions.get(kindPackage);
  if (options === undefined) {
    options = {
      sections: kindOptionSections(
        kindPackage.optionsSchema,
        kindPackage.descriptors
      ),
      runtimePaths: runtimeOptionPaths(kindPackage.optionsSchema)
    };
    kPackageOptions.set(kindPackage, options);
  }

  return options;
}

export function kindPackageSections(
  kindPackage: KindPackage
): readonly KindOptionSection[] {
  return packageOptions(kindPackage).sections;
}

export function kindRuntimeOptions(
  kindPackages: Iterable<KindPackage>
): RuntimeOptions {
  const runtime: RuntimeOptions = {};
  for (const kindPackage of kindPackages) {
    for (const path of packageOptions(kindPackage).runtimePaths) {
      const value = path.reduce<unknown>(
        (parent, key) => kRecordSchema.safeParse(parent).data?.[key],
        kindPackage.options
      );
      if (value === undefined) {
        continue;
      }

      let target = runtime;
      for (const key of path.slice(0, -1)) {
        const child = kRecordSchema.safeParse(target[key]).data ?? {};
        target[key] = child;
        target = child;
      }
      target[path[path.length - 1]] = structuredClone(value);
    }
  }

  return runtime;
}

export function runtimeOptionPaths(
  schema: Schema
): string[][] {
  function collect(
    node: JsonSchema,
    path: readonly string[]
  ): string[][] {
    return node.runtime === true ?
      [[...path]] :
      properties(node).flatMap(
        ([key, child]) => collect(child, [...path, key])
      );
  }

  return properties(optionsJsonSchema(schema)).flatMap(
    ([key, child]) => collect(child, [key])
  );
}

export function kindOptionSections(
  schema: Schema,
  descriptors: Iterable<AssetKindDescriptor>
): KindOptionSection[] {
  const kindLabels = new Map(
    [...descriptors].map(({ kind, label }) => [kind, label])
  );
  const root = section(null);
  const sections = [root];
  for (const [key, child] of properties(optionsJsonSchema(schema))) {
    const kindLabel = kindLabels.get(key);
    if (kindLabel === undefined || child.type !== "object") {
      place(root, child, [key], key);

      continue;
    }

    const kindSection = section(kindLabel);
    for (const [childKey, grandChild] of properties(child)) {
      place(kindSection, grandChild, [key, childKey], childKey);
    }
    sections.push(kindSection);
  }

  return sections.filter(
    (entry) => entry.fields.length > 0 || entry.groups.length > 0
  );
}

function section(
  label: string | null
): KindOptionSection {
  return {
    label,
    fields: [],
    groups: []
  };
}

function place(
  target: KindOptionSection,
  schema: JsonSchema,
  path: readonly string[],
  key: string
): void {
  const label = title(schema, key);
  const field = readField(schema, path, label);
  if (field !== null) {
    target.fields.push(field);

    return;
  }

  const fields = collect(schema, path, []);
  if (fields.length > 0) {
    target.groups.push({
      path: [...path],
      label,
      fields
    });
  }
}

function collect(
  schema: JsonSchema,
  path: readonly string[],
  labels: readonly string[]
): KindOptionField[] {
  return properties(schema).flatMap(([key, child]) => {
    const childPath = [...path, key];
    const childLabels = [...labels, title(child, key)];
    const field = readField(
      child,
      childPath,
      childLabels.join(kLabelSeparator)
    );

    return field === null ? collect(child, childPath, childLabels) : [field];
  });
}

function readField(
  schema: JsonSchema,
  path: readonly string[],
  label: string
): KindOptionField | null {
  const base: FieldBase = {
    path: [...path],
    label,
    ...(schema.description === undefined ? {} : { description: schema.description })
  };
  const choices = z.array(z.string()).min(1).safeParse(schema.enum).data;
  if (choices !== undefined) {
    const labels = kLabelsSchema.safeParse(schema.labels).data ?? {};

    return {
      ...base,
      type: "choice",
      options: choices.map((value) => {
        return {
          value,
          label: labels[value] ?? value
        };
      }),
      default: typeof schema.default === "string" ? schema.default : undefined
    };
  }
  if (isNumber(schema)) {
    return {
      ...base,
      type: "number",
      ...bounds(schema),
      default: typeof schema.default === "number" ? schema.default : undefined
    };
  }

  const axes = vectorAxes(schema);
  const vectorDefault = kindOptionVector2Schema.safeParse(schema.default);
  if (axes === null || !vectorDefault.success) {
    return null;
  }

  const [x, y] = axes.map(bounds);

  return {
    ...base,
    type: "vector2",
    min: tighter(x.min, y.min, Math.max),
    max: tighter(x.max, y.max, Math.min),
    default: vectorDefault.data
  };
}

function optionsJsonSchema(
  schema: Schema
): JsonSchema {
  return z.toJSONSchema(schema, {
    io: "input",
    unrepresentable: "any"
  });
}

function vectorAxes(
  schema: JsonSchema
): [JsonSchema, JsonSchema] | null {
  const axes = new Map(properties(schema));
  const x = axes.get("x");
  const y = axes.get("y");
  if (
    axes.size !== 2 ||
    x === undefined ||
    y === undefined ||
    !isNumber(x) ||
    !isNumber(y)
  ) {
    return null;
  }

  return [x, y];
}

function bounds(
  schema: JsonSchema
): Bounds {
  const { minimum, maximum, exclusiveMinimum, exclusiveMaximum } = schema;
  if (schema.type !== "integer") {
    return {
      min: minimum,
      max: maximum
    };
  }

  return {
    min: tighter(
      minimum,
      typeof exclusiveMinimum === "number" ?
        Math.floor(exclusiveMinimum) + 1 :
        undefined,
      Math.max
    ),
    max: tighter(
      maximum,
      typeof exclusiveMaximum === "number" ?
        Math.ceil(exclusiveMaximum) - 1 :
        undefined,
      Math.min
    )
  };
}

function tighter(
  left: number | undefined,
  right: number | undefined,
  pick: (left: number, right: number) => number
): number | undefined {
  if (left === undefined || right === undefined) {
    return left ?? right;
  }

  return pick(left, right);
}

function isNumber(
  schema: JsonSchema
): boolean {
  return schema.type === "number" || schema.type === "integer";
}

function properties(
  schema: JsonSchema
): [string, JsonSchema][] {
  return Object.entries(schema.properties ?? {}).filter(
    (entry): entry is [string, JsonSchema] => typeof entry[1] === "object"
  );
}

function title(
  schema: JsonSchema,
  key: string
): string {
  return schema.title ?? sentenceCase(key);
}

function sentenceCase(
  key: string
): string {
  const words = key.replaceAll(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();

  return words.charAt(0).toUpperCase() + words.slice(1);
}
