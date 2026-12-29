// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { S3ProjectStorage } from "#src/storage/node/S3ProjectStorage.ts";
import {
  BUCKET,
  S3Service
} from "../../helpers/S3Service.ts";

// CONSTANTS
const kData = new Uint8Array([1, 2, 3]);

describe("S3ProjectStorage", () => {
  test("keeps each project in its own folder, under the prefix when there is one", async() => {
    await using service = await S3Service.listen();

    for (const [prefix, key] of [
      [undefined, "projects/castle/assets/a.png"],
      ["/games/", "games/projects/castle/assets/a.png"],
      ["studio/games", "studio/games/projects/castle/assets/a.png"]
    ]) {
      const storage = new S3ProjectStorage(service.client, { bucket: BUCKET, prefix });
      await storage.assets("castle").write("a.png", kData);

      assert.deepEqual([...service.objects.keys()], [key]);
      service.objects.clear();
    }
  });

  test("removes everything kept for one project", async() => {
    await using service = await S3Service.listen();
    const storage = new S3ProjectStorage(service.client, { bucket: BUCKET });
    const castle = storage.assets("castle");
    for (const name of ["a.png", "b.png", "maps/c.json", ".jollypixel/state.json"]) {
      await castle.write(name, kData);
    }
    await castle.createFolder("drafts");
    await storage.assets("castle2").write("a.png", kData);

    await storage.remove("castle");
    await storage.remove("castle");

    assert.deepEqual([...service.objects.keys()], ["projects/castle2/assets/a.png"]);
  });
});
