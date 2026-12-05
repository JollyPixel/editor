// Import Third-party Dependencies
import {
  TemplateReference,
  type AssetReferenceJSON,
  type SceneTemplateReferenceJSON,
  type SceneTreeReader
} from "@jolly-pixel/asset.scene/client";
import type { TreeNode } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { AssetNaming } from "../../components/SceneComponents.ts";
import {
  PREFAB_ICON,
  TEMPLATE_ICON
} from "../hierarchy/HierarchyRows.ts";
import type {
  TemplateEntry,
  TemplateLibraries
} from "../../scene/TemplateLibraries.ts";

export type TemplateRow =
  | { kind: "template"; reference: SceneTemplateReferenceJSON; local: boolean; }
  | { kind: "library"; scene: AssetReferenceJSON; pinned: boolean; };

export interface TemplateRowSources {
  tree: Pick<SceneTreeReader, "scopedActors">;
  libraries: Pick<TemplateLibraries, "local" | "libraries">;
  naming: AssetNaming;
  renamable: boolean;
}

// CONSTANTS
const kLibraryPrefix = "library:";

export class TemplateRows {
  static readonly EMPTY = new TemplateRows();

  static read(
    sources: TemplateRowSources
  ): TemplateRows {
    const rows = new TemplateRows();
    const counts = instanceCounts(sources.tree);
    for (const entry of sources.libraries.local()) {
      rows.roots.push(rows.#template(entry, counts, sources.renamable, true));
    }
    for (const library of sources.libraries.libraries()) {
      const id = `${kLibraryPrefix}${library.scene.id}`;
      const children = library.templates.map(
        (entry) => rows.#template(entry, counts, false, false)
      );
      rows.#rows.set(id, {
        kind: "library",
        scene: library.scene,
        pinned: library.pinned
      });
      rows.roots.push({
        id,
        label: sources.naming.name(library.scene),
        icon: PREFAB_ICON,
        renamable: false,
        ...libraryDetail(library.loaded, children.length),
        ...children.length > 0 ? { children } : {}
      });
    }

    return rows;
  }

  readonly roots: TreeNode[] = [];

  #rows = new Map<string, TemplateRow>();

  get empty(): boolean {
    return this.roots.length === 0;
  }

  row(
    id: string
  ): TemplateRow | null {
    return this.#rows.get(id) ?? null;
  }

  * libraryIds(): IterableIterator<string> {
    for (const [id, row] of this.#rows) {
      if (row.kind === "library") {
        yield id;
      }
    }
  }

  #template(
    { key: id, reference, name, exported }: TemplateEntry,
    counts: ReadonlyMap<string, number>,
    renamable: boolean,
    local: boolean
  ): TreeNode {
    this.#rows.set(id, {
      kind: "template",
      reference,
      local
    });
    const count = counts.get(id) ?? 0;
    const detail = [
      ...local && exported ? ["shared"] : [],
      count === 1 ? "1 instance" : `${count} instances`
    ].join(" · ");

    return {
      id,
      label: name,
      icon: TEMPLATE_ICON,
      detail,
      renamable
    };
  }
}

function instanceCounts(
  tree: Pick<SceneTreeReader, "scopedActors">
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { template } of tree.scopedActors(null)) {
    if (template !== undefined) {
      const { key } = TemplateReference.from(template);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  return counts;
}

function libraryDetail(
  loaded: boolean,
  templates: number
): Pick<TreeNode, "detail"> {
  if (!loaded) {
    return { detail: "loading…" };
  }

  return templates === 0 ? { detail: "no shared templates" } : {};
}
