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
import type {
  ContextMenuEntry,
  ContextMenuItem
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { AssetSelection } from "../../../src/catalog/AssetSelection.ts";
import { AssetActions } from "../../../src/shell/assets/AssetActions.ts";
import {
  actionChoices,
  assetMenu,
  isNewAssetAction,
  newAssetKind,
  newAssetMenu,
  offersButton
} from "../../../src/shell/assets/assetMenu.ts";
import {
  folderId,
  kindEntry,
  kindSet
} from "../../helpers/assets.ts";
import { createCompanionModel } from "../../helpers/assetTree.ts";

type Outline = Array<string | [string, Outline]>;

// CONSTANTS
const kModel = createCompanionModel();
const kKinds = kindSet([
  kindEntry("voxelmap", "Voxel map", [".voxelmap.json"], {
    parts: [".bin"],
    icon: "kind:voxelmap"
  }),
  kindEntry("pixelart", "Pixel art", [".pixelart"], {
    icon: "kind:pixelart"
  }),
  kindEntry("font", "Font", [".typeface.json"], {
    creatable: false
  })
]);
const kExport: Outline[number] = ["export-as", ["download", "export"]];
const kCreation: Outline = [
  "new-folder",
  ["new-asset", ["new-asset:voxelmap", "new-asset:pixelart"]]
];
const kTexture = selected("asset:texture-hero");
const kMap = selected("asset:map-cave");
const kHero = selected("asset:model-hero");

function selected(
  ...nodeIds: string[]
): AssetSelection {
  return new AssetSelection(kModel, nodeIds);
}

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

function createActions(
  can: (command: string) => boolean = () => true,
  sharing = false
): AssetActions {
  return new AssetActions({ sharing, can });
}

function menuItem(
  id: string,
  selection: AssetSelection,
  actions = createActions()
): ContextMenuItem {
  const item = assetMenu(selection, kKinds, actions)
    .find((entry) => entry !== "separator" && entry.id === id);
  assert.ok(item !== undefined && item !== "separator", id);

  return item;
}

describe("assetMenu", () => {
  test("offers what applies to the selected rows, delete last", () => {
    const folder = [...kCreation, "-", "rename", "-", "delete"];
    for (const [name, selection, sharing, expected] of [
      ["the empty area", selected(), false, kCreation],
      ["an asset", kHero, false, [
        "open", "open-window", "-", "rename", "duplicate", "replace", kExport, "-", "delete"
      ]],
      ["a shared asset", kHero, true, [
        "open", "open-window", "-", "rename", "duplicate", "replace", kExport, "share", "-", "delete"
      ]],
      ["an asset stored in parts", kMap, false, [
        "open", "open-window", "-", "rename", "duplicate", "replace", "export", "-", "delete"
      ]],
      ["a folder", selected(folderId("models")), false, folder],
      ["a folder of a studio that shares", selected(folderId("models")), true, folder],
      ["several rows", selected("asset:model-hero", "asset:map-cave"), false, ["delete"]]
    ] as const) {
      assert.deepEqual(
        outline(assetMenu(selection, kKinds, createActions(undefined, sharing))),
        expected,
        name
      );
    }
    assert.deepEqual(menuItem("delete", kHero), {
      id: "delete",
      label: "Delete",
      icon: "trash",
      intent: "danger"
    });
  });

  test("exports an asset as its file, named and iconed after it, or as a ZIP archive", () => {
    assert.deepEqual(menuItem("export-as", kTexture).items, [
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
    assert.equal(menuItem("export", kMap).label, "Export as ZIP");
  });

  test("the export button offers the file while the role may read it, even without the archive right", () => {
    const readOnly = createActions((command) => command === CATALOG_READ);
    const none = createActions(() => false);

    assert.deepEqual(
      actionChoices("export", kTexture, kKinds, readOnly)
        ?.map((entry) => entry !== "separator" && [entry.id, entry.disabled === true]),
      [["download", false], ["export", true]]
    );
    assert.deepEqual(
      [kTexture, kMap].map((selection) => offersButton("export", selection, kKinds, readOnly)),
      [true, false]
    );
    assert.equal(actionChoices("export", kMap, kKinds, readOnly), null);
    assert.equal(actionChoices("rename", kTexture, kKinds, readOnly), null);
    assert.equal(offersButton("export", kTexture, kKinds, none), false);
    assert.equal(menuItem("export-as", kTexture, none).disabled, true);
  });

  test("offers one new asset per creatable kind in a submenu, named, iconed and keyed after it", () => {
    const { items, disabled } = menuItem("new-asset", selected());

    assert.notEqual(disabled, true);
    assert.deepEqual(items, [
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
      newAssetMenu(kKinds).map(({ id }) => [newAssetKind(id), isNewAssetAction(id)]),
      [["voxelmap", true], ["pixelart", true]]
    );
    assert.equal(isNewAssetAction("new-folder"), false);
  });

  test("a role that cannot create assets gets New asset greyed out", () => {
    const actions = createActions((command) => command !== CATALOG_CREATE);

    assert.equal(menuItem("new-asset", selected(), actions).disabled, true);
  });
});
