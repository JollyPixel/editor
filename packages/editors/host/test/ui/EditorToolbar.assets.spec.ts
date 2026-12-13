// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import {
  CATALOG_DELETE,
  CATALOG_RENAME
} from "@jolly-pixel/asset-server/client";
import type {
  ContextMenu,
  ContextMenuItem
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { LaunchNavigator } from "#src/launch/LaunchNavigator.ts";
import { EditorTargets } from "#src/session/EditorTargets.ts";
import type { AssetSwitcher } from "#src/ui/AssetSwitcher.ts";
import { record } from "../helpers/rooms.ts";
import { createToolbarArchives } from "../helpers/session/archives.ts";
import {
  FakeNavigator,
  FakeSessionCatalog
} from "../helpers/session/catalog.ts";
import {
  mountToolbar as mount,
  pick,
  query
} from "../helpers/ui/toolbar.ts";

function voxelMaps(
  records: AssetRecordData[],
  navigator: LaunchNavigator = new FakeNavigator()
): EditorTargets {
  return new EditorTargets({
    catalog: new FakeSessionCatalog(records),
    accepts: "voxelmap",
    current: "forest",
    navigator
  });
}

function menuIds(
  menu: ContextMenu
): string[] {
  return menu.items.map((entry) => (entry === "separator" ? entry : entry.id));
}

function menuItem(
  menu: ContextMenu,
  id: string
): ContextMenuItem {
  const item = menu.items.find(
    (entry): entry is ContextMenuItem => entry !== "separator" && entry.id === id
  );
  assert.ok(item);

  return item;
}

describe("EditorToolbar assets", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("offers the switcher the assets of its own kind only", async() => {
    const element = await mount(
      voxelMaps([record("forest", "voxelmap"), record("hero", "voxelmodel")]),
      null
    );
    const assets = query<AssetSwitcher>(element, "jolly-editor-asset-switcher");
    assert.ok(assets);

    assert.ok(!element.hasAttribute("empty"));
    assert.deepEqual(
      assets.choices.map((choice) => choice.id),
      ["forest"]
    );
  });

  test("lists assets by path without extension and opens the picked one", async() => {
    const navigator = new FakeNavigator();
    const cave = {
      ...record("cave", "voxelmap"),
      path: "maps/cave.voxelmap.json"
    };
    const element = await mount(
      voxelMaps([record("forest", "voxelmap"), cave], navigator),
      null
    );
    const assets = query<AssetSwitcher>(element, "jolly-editor-asset-switcher");
    assert.ok(assets);

    pick(assets, "cave");

    assert.ok(!element.hasAttribute("empty"));
    assert.deepEqual(
      assets.choices.map((choice) => choice.label),
      ["forest", "maps/cave"]
    );
    assert.deepEqual(navigator.navigations, [
      {
        target: "cave",
        tag: null
      }
    ]);
  });

  test("a renamed asset is relabelled in the switcher", async() => {
    const catalog = new FakeSessionCatalog([
      record("forest", "voxelmap"),
      record("cave", "voxelmap")
    ]);
    const element = await mount(new EditorTargets({
      catalog,
      accepts: "voxelmap",
      current: "forest",
      navigator: new FakeNavigator()
    }), null);

    await catalog.rename("cave", "maps/grotto.voxelmap");
    await element.updateComplete;

    const assets = query<AssetSwitcher>(element, "jolly-editor-asset-switcher");
    assert.ok(assets);
    assert.deepEqual(
      assets.choices.map((choice) => choice.label),
      ["forest", "maps/grotto"]
    );
  });

  test("the asset menu offers the archive actions the session allows and runs the picked one", async() => {
    const archives = createToolbarArchives({
      canImport: true,
      canReset: true
    });
    const element = await mount(
      voxelMaps([record("forest", "voxelmap"), record("cave", "voxelmap")]),
      null,
      { archives }
    );
    const menu = query<ContextMenu>(element, "#toolbar-menu");
    assert.ok(menu);

    const more = query(element, "#more-actions");
    assert.ok(more);
    more.click();
    menu.dispatchEvent(new CustomEvent("jolly-context-action", {
      detail: { id: "export" }
    }));
    await element.updateComplete;

    assert.deepEqual(menuIds(menu), [
      "rename",
      "export",
      "import",
      "separator",
      "delete",
      "reset"
    ]);
    assert.ok(!menuItem(menu, "delete").disabled);
    assert.deepEqual(archives.calls, ["download"]);
  });

  test("the asset menu hides what the session refuses and never deletes the last asset", async() => {
    const element = await mount(
      voxelMaps([record("forest", "voxelmap")]),
      null,
      { archives: createToolbarArchives({ canImport: false }) }
    );
    const menu = query<ContextMenu>(element, "#toolbar-menu");
    assert.ok(menu);

    const more = query(element, "#more-actions");
    assert.ok(more);
    more.click();
    menu.dispatchEvent(new CustomEvent("jolly-context-action", {
      detail: { id: "delete" }
    }));
    await element.updateComplete;

    assert.deepEqual(menuIds(menu), ["rename", "export", "separator", "delete"]);
    assert.equal(menuItem(menu, "delete").disabled, true);
    assert.equal(query(element, ".error"), null);
  });

  test("the asset menu greys out rename and delete for a role without those rights", async() => {
    const catalog = new FakeSessionCatalog([
      record("forest", "voxelmap"),
      record("cave", "voxelmap")
    ]);
    catalog.refuse(CATALOG_RENAME, CATALOG_DELETE);
    const element = await mount(
      new EditorTargets({
        catalog,
        accepts: "voxelmap",
        current: "forest",
        navigator: new FakeNavigator()
      }),
      null
    );
    const menu = query<ContextMenu>(element, "#toolbar-menu");
    assert.ok(menu);

    const more = query(element, "#more-actions");
    assert.ok(more);
    more.click();

    assert.equal(menuItem(menu, "rename").disabled, true);
    assert.equal(menuItem(menu, "delete").disabled, true);
    assert.ok(!menuItem(menu, "export").disabled);
  });

  test("the asset menu exports a dependency picked in its submenu", async() => {
    const archives = createToolbarArchives({
      canImport: false,
      dependencies: [
        {
          ...record("stone", "blockset"),
          path: "blocksets/stone.blockset.json"
        }
      ]
    });
    const element = await mount(
      voxelMaps([record("forest", "voxelmap")]),
      null,
      { archives }
    );
    const menu = query<ContextMenu>(element, "#toolbar-menu");
    assert.ok(menu);

    const more = query(element, "#more-actions");
    assert.ok(more);
    more.click();
    menu.dispatchEvent(new CustomEvent("jolly-context-action", {
      detail: { id: "dependency:stone" }
    }));
    await element.updateComplete;

    assert.deepEqual(
      menuItem(menu, "dependencies").items?.map(
        (entry) => (entry === "separator" ? entry : entry.label)
      ),
      ["blocksets/stone"]
    );
    assert.deepEqual(archives.calls, ["download stone"]);
  });
});
