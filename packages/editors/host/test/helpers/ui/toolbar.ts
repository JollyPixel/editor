// Import Node.js Dependencies
import { setTimeout } from "node:timers/promises";

// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import type { ContextMenu } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { EditorToolbar } from "#src/ui/index.ts";
import "#src/ui/index.ts";
import {
  EditorToolbarSources,
  type EditorToolbarArchives,
  type EditorToolbarSourcesOptions
} from "#src/ui/EditorToolbarSources.ts";
import { EditorTargets } from "#src/session/EditorTargets.ts";
import {
  FakeNavigator,
  FakeSessionCatalog
} from "../session/catalog.ts";
import {
  find,
  fire,
  mountElement
} from "./elements.ts";
import { createLantern } from "./lantern.ts";

export interface FakeToolbarArchives extends EditorToolbarArchives {
  calls: string[];
}

export function createToolbarArchives(
  overrides: Partial<EditorToolbarArchives> = {}
): FakeToolbarArchives {
  const calls: string[] = [];
  async function call(
    name: string
  ): Promise<void> {
    calls.push(name);
  }

  return {
    calls,
    canImport: false,
    canReset: false,
    dependencies: [],
    download: () => call("download"),
    downloadAsset: (assetId) => call(`download ${assetId}`),
    pickAndImport: () => call("import"),
    reset: () => call("reset"),
    ...overrides
  };
}

export function fakeTargets(
  records: AssetRecordData[]
) {
  const catalog = new FakeSessionCatalog(records);
  const navigator = new FakeNavigator();

  return {
    catalog,
    navigator,
    targets: new EditorTargets({
      catalog,
      accepts: "voxelmap",
      current: "forest",
      navigator
    })
  };
}

export async function mountToolbar(
  sources: Partial<EditorToolbarSourcesOptions> = {}
): Promise<EditorToolbar> {
  const element = await mountElement("jolly-editor-toolbar", {
    sources: new EditorToolbarSources({
      targets: null,
      tags: null,
      archives: createToolbarArchives(),
      lantern: createLantern().lantern,
      ...sources
    })
  });
  await setTimeout();
  await element.updateComplete;

  return element;
}

export async function pickMenuItem(
  element: EditorToolbar,
  id: string
): Promise<ContextMenu["items"]> {
  const menu = find<ContextMenu>(element, "#toolbar-menu");
  fire(menu, "jolly-context-action", { id });
  await setTimeout();
  await element.updateComplete;

  return menu.items;
}
