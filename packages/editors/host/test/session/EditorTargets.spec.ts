// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CATALOG_DELETE,
  CATALOG_RENAME
} from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import { EditorTargets } from "#src/session/EditorTargets.ts";
import { LastTargetError } from "#src/session/errors/LastTargetError.ts";
import { record } from "../helpers/rooms.ts";
import { FakeSessionCatalog } from "../helpers/session/catalog.ts";

interface SetupOptions {
  current?: string;
  name?: string | null;
  confirm?: boolean;
}

function setup(
  options: SetupOptions = {}
) {
  const {
    current = "forest",
    name = null,
    confirm = true
  } = options;
  const catalog = new FakeSessionCatalog([
    {
      ...record("forest", "voxelmap"),
      path: "maps/forest.voxelmap.json"
    },
    record("tex", "pixelart"),
    {
      ...record("cave", "voxelmap"),
      path: "maps/cave.voxelmap.json"
    }
  ]);
  const { calls } = catalog;

  return {
    catalog,
    calls,
    targets: new EditorTargets({
      catalog,
      accepts: "voxelmap",
      current,
      navigator: {
        navigate: async(target, tag) => void calls.push(`navigate ${target} ${tag}`)
      },
      browser: {
        prompt: async({ defaultValue }) => {
          calls.push(`prompt ${defaultValue}`);

          return name;
        },
        confirm: async() => {
          calls.push("confirm");

          return confirm;
        }
      }
    })
  };
}

describe("EditorTargets", () => {
  test("lists the records of the accepted kind by path, and opens another one", async() => {
    const { calls, targets } = setup();
    assert.deepEqual(Array.from(targets, (target) => target.id), ["cave", "forest"]);

    await targets.open("forest");
    await targets.open("cave");

    assert.deepEqual(calls, ["navigate cave null"]);
  });

  test("announces catalog changes to the accepted records until disposed", async() => {
    const { catalog, targets } = setup();
    let changes = 0;
    targets.on("change", () => changes++);

    await catalog.rename("tex", "textures/bark.pixelart");
    assert.equal(changes, 0);
    await catalog.rename("cave", "maps/grotto.voxelmap.json");
    targets.dispose();
    await catalog.rename("forest", "maps/woods.voxelmap.json");
    catalog.refuse(CATALOG_RENAME);

    assert.equal(changes, 1);
  });

  test("renaming keeps the folder and extension, and needs another name", async() => {
    for (const [name, expected] of [
      [" woods ", ["rename forest maps/woods.voxelmap.json"]],
      [null, []],
      ["", []],
      ["forest", []]
    ] as const) {
      const { calls, targets } = setup({ name });

      await targets.renameCurrent();

      assert.deepEqual(calls, ["prompt forest", ...expected], String(name));
    }
  });

  test("deleting opens the next target before removing, once confirmed", async() => {
    for (const [current, confirm, expected] of [
      ["cave", true, ["navigate forest null", "remove cave"]],
      ["forest", true, ["navigate cave null", "remove forest"]],
      ["forest", false, []]
    ] as const) {
      const { calls, targets } = setup({ current, confirm });

      await targets.removeCurrent();

      assert.deepEqual(calls, ["confirm", ...expected], current);
    }
  });

  test("refuses to delete a target in use or the last one before asking", async() => {
    const { catalog, calls, targets } = setup();
    catalog.dependents.set("forest", [
      {
        ...record("hut", "voxelmodel"),
        path: "props/hut.voxelmodel.json"
      }
    ]);
    await assert.rejects(targets.removeCurrent(), {
      name: "TargetInUseError",
      dependents: ["props/hut"]
    });

    assert.equal(targets.canRemoveCurrent, true);
    catalog.assets = catalog.assets.filter((asset) => asset.id !== "cave");
    assert.equal(targets.canRemoveCurrent, false);
    await assert.rejects(targets.removeCurrent(), LastTargetError);
    assert.deepEqual(calls, []);
  });

  test("a role without the rename and delete rights leaves the target alone", async() => {
    const { catalog, calls, targets } = setup({ name: "woods" });
    let changes = 0;
    targets.on("change", () => changes++);
    assert.equal(targets.canRenameCurrent, true);

    catalog.refuse(CATALOG_RENAME, CATALOG_DELETE);
    await targets.renameCurrent();
    await targets.removeCurrent();

    assert.equal(changes, 1);
    assert.deepEqual([targets.canRenameCurrent, targets.canRemoveCurrent], [false, false]);
    assert.deepEqual(calls, []);
  });
});
