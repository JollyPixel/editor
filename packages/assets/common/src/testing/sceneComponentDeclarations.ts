// Import Node.js Dependencies
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

export interface DeclaredComponentDefinition {
  readonly type: string;
  readonly assets?: Readonly<Record<string, {
    readonly kind: { readonly value: string; };
  }>>;
  slotType?(
    slot: string,
    reference: { id: string; kind: string; }
  ): unknown;
}

export interface DeclaredComponentPackage {
  readonly definitions: readonly DeclaredComponentDefinition[];
}

interface SceneComponentManifestEntry {
  assets?: Record<string, string>;
}

export function assertDeclaresSceneComponents(
  packageDir: string,
  components: DeclaredComponentPackage
): void {
  const manifest = fs.readFileSync(path.join(packageDir, "package.json"), "utf8");
  const { sceneComponents } = JSON.parse(manifest).jollypixel;

  const declarations = Object.fromEntries(components.definitions.map((definition) => {
    const declared: SceneComponentManifestEntry = sceneComponents[definition.type] ?? {};
    const patterns = Object.entries(declared.assets ?? {}).filter(([slot, kind]) => (
      slot.endsWith("*") &&
      (definition.slotType?.(slot, { id: slot, kind }) ?? null) !== null
    ));
    const slots = [
      ...Object.entries(definition.assets ?? {}).map(([slot, type]) => [slot, type.kind.value]),
      ...patterns
    ];
    const entry: SceneComponentManifestEntry = slots.length === 0 ?
      {} :
      { assets: Object.fromEntries(slots) };

    return [definition.type, entry];
  }));

  assert.deepEqual(declarations, sceneComponents);
}
