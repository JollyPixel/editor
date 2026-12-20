// Import Third-party Dependencies
import {
  describeErrors,
  isSchema,
  SchemaParser,
  type Schema
} from "@jolly-pixel/network";
import * as z from "zod/mini";
import { is } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type {
  AssetKindDescriptor,
  LoadedAssetKind
} from "../../model/kinds/AssetKindDescriptor.ts";
import type { AnyAssetKindHandler } from "../../model/kinds/AssetKindHandler.ts";
import type { AssetKindPackage } from "../../model/kinds/AssetKindPackage.ts";
import {
  BUILT_IN_ASSET_KINDS,
  BUILT_IN_KINDS_PACKAGE
} from "../../model/kinds/handlers/builtIn.ts";

// CONSTANTS
export const KINDS_EXPORT = "ASSET_KINDS";
const kDescriptorsParser = new SchemaParser(z.array(z.object({
  kind: z.string(),
  label: z.string(),
  extension: z.string(),
  icon: z.optional(z.object({
    svg: z.string(),
    tone: z.optional(z.string()),
    viewBox: z.optional(z.string())
  })),
  creatable: z.optional(z.boolean()),
  capabilities: z.optional(z.array(z.object({
    name: z.string(),
    label: z.string(),
    events: z.array(z.string())
  })))
})));

export type PackageLoader = (
  packageName: string
) => Promise<unknown>;

export class KindPackage {
  readonly name: string;
  readonly options: Readonly<Record<string, unknown>>;
  readonly descriptors: readonly LoadedAssetKind[];
  readonly handlers: readonly AnyAssetKindHandler[];

  #kinds: AssetKindPackage;

  static async load(
    name: string,
    options: Readonly<Record<string, unknown>>,
    load: PackageLoader
  ): Promise<KindPackage> {
    let exports: unknown;
    try {
      exports = await load(name);
    }
    catch (error) {
      throw new TypeError(
        `Cannot load the kind package "${name}".`,
        { cause: error }
      );
    }

    const kinds = is.object(exports) && KINDS_EXPORT in exports ?
      exports[KINDS_EXPORT] :
      undefined;
    if (!isAssetKindPackage(kinds)) {
      throw new TypeError(`"${name}" does not export "${KINDS_EXPORT}".`);
    }

    return KindPackage.#from(
      name,
      kinds,
      recognizedOptions(kinds.optionsSchema, options)
    );
  }

  static builtIn(): KindPackage {
    return KindPackage.#from(BUILT_IN_KINDS_PACKAGE, BUILT_IN_ASSET_KINDS, {});
  }

  static #from(
    name: string,
    kinds: AssetKindPackage,
    options: Readonly<Record<string, unknown>>
  ): KindPackage {
    const descriptors = kDescriptorsParser.parse(
      kinds.descriptors
    );
    if (descriptors.err) {
      throw new TypeError(
        `"${name}" exports invalid "${KINDS_EXPORT}" descriptors.`
      );
    }

    const parsedOptions = new SchemaParser(
      kinds.optionsSchema
    ).parse(options);
    if (parsedOptions.err) {
      throw new TypeError(
        `"${name}" received invalid options: ${describeErrors(parsedOptions.val)}`
      );
    }

    return new KindPackage({
      name,
      kinds,
      options,
      descriptors: descriptors.val,
      handlers: kinds.handlers(options)
    });
  }

  constructor(
    data: {
      name: string;
      kinds: AssetKindPackage;
      options: Readonly<Record<string, unknown>>;
      descriptors: readonly AssetKindDescriptor[];
      handlers: readonly AnyAssetKindHandler[];
    }
  ) {
    const handlers = new Map(
      data.handlers.map((handler) => [handler.kind, handler])
    );
    this.descriptors = data.descriptors.map((descriptor) => {
      const handler = handlers.get(descriptor.kind);
      if (handler === undefined) {
        throw new TypeError(
          `"${data.name}" describes the asset kind "${descriptor.kind}" without handling it.`
        );
      }

      const { maxContentBytes, companions = [], parts } = handler;

      return {
        ...descriptor,
        convertsFrom: Object.keys(handler.conversions ?? {}),
        extensions: Object.keys(handler.extensions),
        companions: companions.map((companion) => companion.kind),
        parts: Object.keys(parts?.extension ?? {}),
        ...(maxContentBytes === undefined ? {} : { maxContentBytes }),
        ...(handler.preview === undefined ? {} : { preview: "server" })
      } satisfies LoadedAssetKind;
    });
    this.name = data.name;
    this.options = structuredClone(data.options);
    this.handlers = [...data.handlers];
    this.#kinds = data.kinds;
  }

  get optionsSchema(): Schema {
    return this.#kinds.optionsSchema;
  }

  withOptions(
    options: Readonly<Record<string, unknown>>
  ): KindPackage {
    const next = KindPackage.#from(this.name, this.#kinds, options);
    if (handledKinds(next) !== handledKinds(this)) {
      throw new TypeError(
        `"${this.name}" cannot change the asset kinds it handles.`
      );
    }

    return next;
  }
}

function recognizedOptions(
  schema: Schema,
  options: Readonly<Record<string, unknown>>
): Readonly<Record<string, unknown>> {
  const parsed = z.safeParse(schema, options);
  if (parsed.success) {
    return options;
  }

  return parsed.error.issues.reduce<Readonly<Record<string, unknown>>>(
    (recognized, issue) => (
      issue.code === "unrecognized_keys" ?
        withoutKeys(recognized, issue.path, issue.keys) :
        recognized
    ),
    options
  );
}

function withoutKeys(
  record: Readonly<Record<string, unknown>>,
  path: readonly PropertyKey[],
  keys: readonly string[]
): Record<string, unknown> {
  const [head, ...rest] = path;
  if (head === undefined) {
    return Object.fromEntries(
      Object.entries(record).filter(([key]) => !keys.includes(key))
    );
  }

  const child = record[String(head)];

  return is.plainObject(child) ?
    {
      ...record,
      [String(head)]: withoutKeys(child, rest, keys)
    } :
    { ...record };
}

function handledKinds(
  kindPackage: KindPackage
): string {
  return kindPackage.handlers.map((handler) => handler.kind).join(",");
}

function isAssetKindPackage(
  value: unknown
): value is AssetKindPackage {
  return typeof value === "object" &&
    value !== null &&
    "descriptors" in value &&
    "handlers" in value &&
    typeof value.handlers === "function" &&
    "optionsSchema" in value &&
    isSchema(value.optionsSchema);
}
