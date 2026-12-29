// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { ProjectRecord } from "#src/storage/node/ProjectStorage.ts";
import { S3ProjectStorage } from "#src/storage/node/S3ProjectStorage.ts";
import {
  BUCKET,
  S3Service
} from "../../helpers/S3Service.ts";

// CONSTANTS
const kData = new Uint8Array([1, 2, 3]);

function record(
  slug: string,
  id: string = randomUUID()
): ProjectRecord {
  return {
    version: 1,
    id,
    slug,
    archived: false,
    file: {
      version: 1,
      id
    }
  };
}

describe("S3ProjectStorage", () => {
  test("keeps each project in its own folder, under the prefix when there is one", async() => {
    await using service = await S3Service.listen();
    const castle = record("castle");

    for (const [prefix, folder] of [
      [undefined, ""],
      ["/games/", "games/"],
      ["studio/games", "studio/games/"]
    ]) {
      const storage = new S3ProjectStorage(service.client, { bucket: BUCKET, prefix });
      await storage.assets("castle").write("a.png", kData);
      await storage.saveRecord(castle);

      assert.deepEqual([...service.objects.keys()], [
        `${folder}projects/castle/assets/a.png`,
        `${folder}records/${castle.id}.json`
      ]);
      service.objects.clear();
    }
  });

  test("lists the records it can read, whatever else the bucket holds", async(t: TestContext) => {
    const errors = t.mock.method(console, "error", () => undefined);
    await using service = await S3Service.listen();
    const storage = new S3ProjectStorage(service.client, { bucket: BUCKET });
    const records = [record("castle"), record("forest"), record("moon")];
    for (const saved of records) {
      await storage.saveRecord(saved);
      await storage.assets(saved.id).write("a.png", kData);
    }
    service.objects.set("records/broken.json", {
      body: Buffer.from("{"),
      metadata: {}
    });

    const listed = await storage.records();

    assert.deepEqual(
      listed.sort((left, right) => left.slug.localeCompare(right.slug)),
      records
    );
    assert.equal(errors.mock.callCount(), 1);
  });

  test("removes everything kept for one project", async() => {
    await using service = await S3Service.listen();
    const storage = new S3ProjectStorage(service.client, { bucket: BUCKET });
    const { id } = record("castle");
    await storage.saveRecord(record("castle", id));
    for (const name of ["a.png", "b.png", "maps/c.json", ".jollypixel/state.json"]) {
      await storage.assets(id).write(name, kData);
    }
    await storage.assets(id).createFolder("drafts");
    await storage.assets(`${id}2`).write("a.png", kData);

    await storage.remove(id);
    await storage.remove(id);

    assert.deepEqual([...service.objects.keys()], [`projects/${id}2/assets/a.png`]);
  });
});
