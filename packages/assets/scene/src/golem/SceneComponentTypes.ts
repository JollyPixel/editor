// Import Third-party Dependencies
import {
  isScriptPropertySlot,
  SCRIPT_COMPONENT_TYPE
} from "@jolly-pixel/ecs";
import * as z from "zod/mini";

// Import Internal Dependencies
import type { SceneComponentJSON } from "../network/client.ts";
import { ComponentSlotError } from "./errors/ComponentSlotError.ts";
import { UnknownComponentError } from "./errors/UnknownComponentError.ts";

// CONSTANTS
const kSlotWildcard = "*";
const kDeclarationSchema = z.object({
  type: z.string(),
  assets: z.record(z.string(), z.string())
});
const kKindPackagesSchema = z.array(z.object({
  sceneComponents: z.array(kDeclarationSchema)
}));

export type SceneComponentDeclaration = z.output<typeof kDeclarationSchema>;

export type ComponentAssets = Readonly<Record<
  string,
  { readonly kind: string; } | null
>>;

export class SceneComponentTypes {
  static parse(
    kindPackages: readonly unknown[]
  ): SceneComponentTypes {
    return new SceneComponentTypes(
      z.parse(kKindPackagesSchema, kindPackages)
        .flatMap((kindPackage) => kindPackage.sceneComponents)
    );
  }

  #slots: ReadonlyMap<string, Readonly<Record<string, string>>>;

  constructor(
    declarations: Iterable<SceneComponentDeclaration>
  ) {
    this.#slots = new Map(Array.from(
      declarations,
      ({ type, assets }) => [type, assets]
    ));
  }

  assertValid(
    type: string,
    assets: ComponentAssets
  ): void {
    const slots = this.#slots.get(type);
    if (slots === undefined) {
      throw new UnknownComponentError(type, [...this.#slots.keys()]);
    }

    for (const [slot, reference] of Object.entries(assets)) {
      const declared = Object.hasOwn(slots, slot) ?
        slot :
        Object.keys(slots).find((name) => (
          name.endsWith(kSlotWildcard) && slot.startsWith(name.slice(0, -1))
        ));
      if (declared === undefined) {
        const names = Object.keys(slots);

        throw new ComponentSlotError(
          type,
          slot,
          `does not exist; its slots: ${names.join(", ") || "none"}`
        );
      }
      const kind = slots[declared];
      if (reference !== null && reference.kind !== kind) {
        throw new ComponentSlotError(
          type,
          slot,
          `takes a "${kind}" asset, not a "${reference.kind}"`
        );
      }
    }
  }

  assertBindings(
    type: string,
    bindings: SceneComponentJSON["bindings"] = {}
  ): void {
    const field = type === SCRIPT_COMPONENT_TYPE ?
      undefined :
      Object.keys(bindings).find(isScriptPropertySlot);
    if (field !== undefined) {
      throw new ComponentSlotError(
        type,
        field,
        `is a script field; only a "${SCRIPT_COMPONENT_TYPE}" component has references`
      );
    }
  }
}
