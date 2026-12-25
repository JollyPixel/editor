// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { askImportConflictPolicy } from "#src/session/dialogs/askImportConflictPolicy.ts";
import { askNewTag } from "#src/session/dialogs/askNewTag.ts";
import { record } from "../helpers/rooms.ts";
import { openDialog } from "../helpers/ui/dialog.ts";
import { fire } from "../helpers/ui/elements.ts";

describe("session dialogs", () => {
  test("askImportConflictPolicy offers only a copy when existing kinds differ", async(t) => {
    const [grass, map] = [record("grass", "pixelart"), record("map", "voxelmap")];
    for (const [incompatible, labels] of [
      [[], ["Cancel", "Keep mine", "Replace", "Import as copy"]],
      [[grass], ["Cancel", "Import as copy"]]
    ] satisfies [typeof grass[], string[]][]) {
      const asked = askImportConflictPolicy({
        live: [grass],
        fresh: [],
        sharedDependents: [{ ...grass, dependents: [map] }],
        incompatible
      });
      const { dialog, buttons } = await openDialog(t);

      assert.match(dialog.textContent ?? "", /grass\.pixelart is used by map\.voxelmap/);
      assert.deepEqual([...buttons.keys()], labels);
      buttons.get("Import as copy")?.click();
      assert.equal(await asked, "copy");
      dialog.remove();
    }
  });

  test("askNewTag resolves the trimmed name and message, or null on Cancel", async(t) => {
    for (const [label, expected] of [
      ["Create", { name: "v1", message: "lit" }],
      ["Cancel", null]
    ] as const) {
      const asked = askNewTag();
      const { dialog, buttons } = await openDialog(t);
      const [name, message] = dialog.querySelectorAll("jolly-text");
      fire(name, "jolly-input", { value: " v1 " });
      fire(message, "jolly-change", { value: "lit " });

      buttons.get(label)?.click();

      assert.deepEqual(await asked, expected);
      dialog.remove();
    }
  });
});
