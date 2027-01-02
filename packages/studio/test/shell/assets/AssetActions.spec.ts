// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CATALOG_CREATE,
  CATALOG_DELETE,
  CATALOG_RENAME
} from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import { AssetSelection } from "../../../src/catalog/AssetSelection.ts";
import {
  AssetActions,
  type AssetAction
} from "../../../src/shell/assets/AssetActions.ts";
import { folderId } from "../../helpers/assets.ts";
import { createCompanionModel } from "../../helpers/assetTree.ts";

// CONSTANTS
const kModel = createCompanionModel();
const kHero = "asset:model-hero";
const kEvery: readonly AssetAction[] = [
  "open",
  "open-window",
  "new-folder",
  "rename",
  "duplicate",
  "delete",
  "replace",
  "download",
  "export",
  "share"
];

function allowed(
  nodeIds: readonly string[],
  actions = new AssetActions({
    sharing: true,
    can: () => true
  })
): AssetAction[] {
  const selection = new AssetSelection(kModel, nodeIds);

  return kEvery.filter((action) => actions.allows(action, selection));
}

describe("AssetActions", () => {
  test("allows what applies to the selected rows", () => {
    for (const [selected, nodeIds, expected] of [
      ["nothing", [], ["new-folder"]],
      ["an asset", [kHero], kEvery],
      ["a folder", [folderId("models")], ["new-folder", "rename", "delete"]],
      ["several rows", [kHero, "asset:map-cave"], ["new-folder", "delete"]]
    ] as const) {
      assert.deepEqual(allowed(nodeIds), expected, selected);
    }
  });

  test("share is neither offered nor allowed when the studio cannot share", () => {
    const actions = new AssetActions({
      sharing: false,
      can: () => true
    });

    assert.deepEqual(
      ["share", "export", "unknown"].map((action) => actions.offers(action)),
      [false, true, false]
    );
    assert.deepEqual(allowed([kHero], actions), kEvery.slice(0, -1));
    assert.deepEqual(
      actions.buttons().map((button) => button.id),
      ["new-folder", "rename", "delete", "replace", "export"]
    );
  });

  test("an action the role may not send is greyed out in the menu and refused", () => {
    const refused = new Set<string>([CATALOG_CREATE, CATALOG_RENAME, CATALOG_DELETE]);
    const actions = new AssetActions({
      sharing: true,
      can: (command) => !refused.has(command)
    });

    assert.deepEqual(
      allowed([kHero], actions),
      kEvery.filter((action) => action !== "rename" && action !== "delete")
    );
    assert.deepEqual(
      actions.menuItems(["open", "rename", "delete"]).map(({ id, disabled }) => [id, disabled === true]),
      [["open", false], ["rename", true], ["delete", true]]
    );
    assert.deepEqual([actions.canCreate, actions.canMove], [false, false]);
  });
});
