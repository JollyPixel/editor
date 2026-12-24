// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CATALOG_PLAN,
  CatalogRejectedError,
  type ImportPlan
} from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import { DroppedFile } from "../../../src/browser/DroppedFile.ts";
import { AssetPath } from "../../../src/catalog/AssetPath.ts";
import { commandsFailingAt } from "../../helpers/assetCommands.ts";
import {
  kindEntry,
  record
} from "../../helpers/assets.ts";
import { readChips } from "../../helpers/notifications.ts";

function droppedFile(
  name: string
): DroppedFile {
  return new DroppedFile(new File(["bytes"], name));
}

function importPlan(
  live: string[] = []
): ImportPlan {
  return {
    live: live.map((id) => record(id, "pixelart", `sprites/${id}.pixelart`)),
    fresh: [],
    sharedDependents: [],
    incompatible: []
  };
}

describe("AssetCommands dropped files", () => {
  test("adds a dropped file at its path, converted from its format when asked", async() => {
    const { commands, created, errors } = commandsFailingAt(-1);
    const pixelArt = kindEntry("pixelart", "Pixel art", [".pixelart"], {
      convertsFrom: [".png"]
    });

    for (const [path, convertTo] of [
      ["sprites/hero.pixelart", pixelArt],
      ["sprites/hero.PNG", null]
    ] as const) {
      await commands.add(
        AssetPath.parse(path),
        droppedFile("hero.PNG"),
        convertTo,
        () => undefined
      );
    }

    const content = new TextEncoder().encode("bytes");
    assert.partialDeepStrictEqual(created, [
      ["sprites/hero.pixelart", content, { kind: "pixelart", from: ".png", onConflict: "suffix" }],
      ["sprites/hero.PNG", content, { kind: undefined, from: undefined, onConflict: "suffix" }]
    ]);
    assert.deepEqual(errors, []);
  });

  test("asks how to import an archive only when some of its assets exist", async() => {
    for (const [live, answer, asks, imported] of [
      [[], "copy", 0, ["keep"]],
      [["a", "b"], "replace", 1, ["replace"]],
      [["a", "b"], null, 1, []]
    ] as const) {
      const plan = importPlan([...live]);
      const { commands, imports } = commandsFailingAt(-1, { plan });
      const asked: ImportPlan[] = [];

      assert.equal(
        await commands.importIfArchive(droppedFile("pack.zip"), async(conflicts) => {
          asked.push(conflicts);

          return answer;
        }),
        true
      );

      assert.equal(asked.length, asks);
      assert.ok(asked.every((conflicts) => conflicts === plan));
      assert.deepEqual(imports, imported);
    }
  });

  test("answers false for a .zip the catalog refuses to plan, and reports other failures", async() => {
    for (const [plan, handled, chips] of [
      [new CatalogRejectedError("not an asset archive", CATALOG_PLAN), false, []],
      [new Error("connection closed"), true, ["error Could not import \"pack.zip\": connection closed"]],
      [importPlan(), true, ["error Could not import \"pack.zip\": disk full"]]
    ] as const) {
      const { commands, notifications } = commandsFailingAt(0, { plan });

      assert.equal(
        await commands.importIfArchive(droppedFile("pack.zip"), async() => "keep"),
        handled
      );
      assert.deepEqual(readChips(notifications), chips);
    }
  });

  test("names each asset an archive import could not write", async() => {
    const { commands, errors, notifications } = commandsFailingAt(-1, {
      plan: importPlan(),
      failed: [
        {
          ...record("a", "pixelart", "sprites/a.pixelart"),
          reason: "unknown kind"
        }
      ]
    });

    await commands.importIfArchive(droppedFile("pack.zip"), async() => "keep");

    assert.deepEqual(errors, []);
    assert.deepEqual(readChips(notifications), [
      "warning Imported \"pack.zip\": \"sprites/a.pixelart\": unknown kind"
    ]);
  });
});
