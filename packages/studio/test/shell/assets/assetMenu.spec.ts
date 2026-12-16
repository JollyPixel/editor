// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CATALOG_CREATE,
  CATALOG_READ
} from "@jolly-pixel/asset-server/client";
import type { ContextMenuEntry } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { AssetKindSet } from "../../../src/catalog/AssetKindSet.ts";
import { AssetPath } from "../../../src/catalog/AssetPath.ts";
import { AssetSelection } from "../../../src/catalog/AssetSelection.ts";
import {
  assetNodeId,
  folderNodeId
} from "../../../src/catalog/AssetTreeModel.ts";
import { AssetActions } from "../../../src/shell/assets/AssetActions.ts";
import {
  actionChoices,
  assetMenu,
  isNewAssetAction,
  newAssetKind,
  newAssetMenu,
  offersButton
} from "../../../src/shell/assets/assetMenu.ts";
import { createCompanionModel } from "../../helpers/assetTree.ts";

// CONSTANTS
const kModel = createCompanionModel();
const kKinds = new AssetKindSet({
  kinds: [
    {
      kind: "voxelmap",
      label: "Voxel map",
      extension: ".voxelmap.json",
      extensions: [".voxelmap.json"],
      parts: [".bin"],
      icon: "kind:voxelmap"
    },
    {
      kind: "pixelart",
      label: "Pixel art",
      extension: ".pixelart",
      extensions: [".pixelart"],
      icon: "kind:pixelart"
    },
    {
      kind: "font",
      label: "Font",
      extension: ".typeface.json",
      extensions: [".typeface.json"],
      creatable: false
    }
  ],
  editors: [],
  maxContentBytes: 1024
});
const kExport: Outline[number] = ["export-as", ["download", "export"]];
const kCreation: Outline = [
  "new-folder",
  ["new-asset", ["new-asset:voxelmap", "new-asset:pixelart"]]
];

type Outline = Array<string | [string, Outline]>;

function outline(
  entries: readonly ContextMenuEntry[]
): Outline {
  return entries.map((entry): Outline[number] => {
    if (entry === "separator") {
      return "-";
    }

    return entry.items === undefined ?
      entry.id :
      [entry.id, outline(entry.items)];
  });
}

function rights(
  granted: readonly string[]
): AssetActions {
  return new AssetActions({
    sharing: false,
    can: (command) => granted.includes(command)
  });
}

function enabledIds(
  entries: readonly ContextMenuEntry[] | null
): string[] {
  return (entries ?? []).flatMap((entry) => (
    entry === "separator" || entry.disabled === true ? [] : [entry.id]
  ));
}

function buildMenu(
  nodeIds: readonly string[],
  sharing = false
): ContextMenuEntry[] {
  return assetMenu(
    new AssetSelection(kModel, nodeIds),
    kKinds,
    new AssetActions({
      sharing,
      can: () => true
    })
  );
}

describe("assetMenu", () => {
  test("the empty area only offers to create", () => {
    assert.deepEqual(outline(buildMenu([])), kCreation);
  });

  test("an asset opens first, in a tab or a window, deletes last and creates nothing", () => {
    assert.deepEqual(
      outline(buildMenu([assetNodeId("model-hero")])),
      ["open", "open-window", "-", "rename", "replace", kExport, "-", "delete"]
    );
  });

  test("exports an asset as its file, named and iconed after it, or as a ZIP archive", () => {
    const exportMenu = buildMenu([assetNodeId("texture-hero")])
      .find((entry) => entry !== "separator" && entry.id === "export-as");
    assert.ok(exportMenu !== undefined && exportMenu !== "separator");

    assert.deepEqual(exportMenu.items, [
      {
        id: "download",
        label: "hero.pixelart",
        icon: "kind:pixelart"
      },
      {
        id: "export",
        label: "ZIP archive",
        icon: "archive"
      }
    ]);
  });

  test("an asset whose kind stores part files is only exported as a ZIP archive", () => {
    const entries = buildMenu([assetNodeId("map-cave")]);

    assert.deepEqual(
      outline(entries),
      ["open", "open-window", "-", "rename", "replace", "export", "-", "delete"]
    );
    assert.ok(entries.some((entry) => entry !== "separator" && entry.label === "Export as ZIP"));
  });

  test("the export button offers the file while the role may read it, even without the archive right", () => {
    const texture = new AssetSelection(kModel, [assetNodeId("texture-hero")]);
    const map = new AssetSelection(kModel, [assetNodeId("map-cave")]);
    const readOnly = rights([CATALOG_READ]);
    const none = rights([]);

    assert.deepEqual(
      enabledIds(actionChoices("export", texture, kKinds, readOnly)),
      ["download"]
    );
    assert.deepEqual(
      [texture, map].map((selection) => offersButton("export", selection, kKinds, readOnly)),
      [true, false]
    );
    assert.equal(actionChoices("export", map, kKinds, readOnly), null);
    assert.equal(actionChoices("rename", texture, kKinds, readOnly), null);
    assert.equal(offersButton("export", texture, kKinds, none), false);
    assert.ok(assetMenu(texture, kKinds, none).some(
      (entry) => entry !== "separator" && entry.id === "export-as" && entry.disabled === true
    ));
  });

  test("an asset offers a share link only when the studio can share", () => {
    assert.deepEqual(
      outline(buildMenu([assetNodeId("model-hero")], true)),
      ["open", "open-window", "-", "rename", "replace", kExport, "share", "-", "delete"]
    );
    assert.deepEqual(
      outline(buildMenu([folderNodeId(AssetPath.parse("models"))], true)),
      [...kCreation, "-", "rename", "-", "delete"]
    );
  });

  test("a folder creates inside itself and has no export", () => {
    assert.deepEqual(
      outline(buildMenu([folderNodeId(AssetPath.parse("models"))])),
      [...kCreation, "-", "rename", "-", "delete"]
    );
  });

  test("several rows are only deleted together", () => {
    assert.deepEqual(
      outline(buildMenu([assetNodeId("model-hero"), assetNodeId("map-cave")])),
      ["delete"]
    );
  });

  test("offers one new asset per creatable kind in a submenu, named, iconed and keyed after it", () => {
    const [, newAsset] = buildMenu([]);
    assert.ok(newAsset !== "separator");

    assert.deepEqual(newAsset.items, [
      {
        id: "new-asset:voxelmap",
        label: "Voxel map",
        icon: "kind:voxelmap"
      },
      {
        id: "new-asset:pixelart",
        label: "Pixel art",
        icon: "kind:pixelart"
      }
    ]);
    assert.deepEqual(
      newAssetMenu(kKinds).map((item) => newAssetKind(item.id)),
      ["voxelmap", "pixelart"]
    );
    assert.ok(newAssetMenu(kKinds).every((item) => isNewAssetAction(item.id)));
    assert.equal(isNewAssetAction("new-folder"), false);
  });

  test("delete carries the danger intent", () => {
    assert.deepEqual(buildMenu([assetNodeId("model-hero")]).at(-1), {
      id: "delete",
      label: "Delete",
      icon: "trash",
      intent: "danger"
    });
  });

  test("a role that cannot create assets gets New asset greyed out", () => {
    const [, newAsset] = assetMenu(
      new AssetSelection(kModel, []),
      kKinds,
      new AssetActions({
        sharing: false,
        can: (command) => command !== CATALOG_CREATE
      })
    );

    assert.ok(newAsset !== "separator");
    assert.deepEqual([newAsset.id, newAsset.disabled], ["new-asset", true]);
  });
});
