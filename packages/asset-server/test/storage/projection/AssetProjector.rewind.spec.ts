// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { persistence } from "@jolly-pixel/event-store";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import {
  ACTOR,
  syncHarness
} from "../../helpers/backend.ts";

test("files projected from a log since rolled back follow the log again", async() => {
  const source = new MemoryAssetSource();
  let created;
  {
    await using harness = await syncHarness({ source });
    created = await harness.create("a.txt", "one", "a");
    await harness.update("a", "two");
    await harness.update("a", "three");
    await harness.projector.flush();
  }
  await using eventStore = await persistence.memory();
  (await eventStore.writer.append({
    assetId: created.assetId,
    assetType: created.assetType,
    eventType: created.eventType,
    eventData: created.eventData,
    actor: ACTOR
  })).unwrap();

  await using harness = await syncHarness({ source, eventStore });
  await harness.projector.flush();
  assert.deepEqual(await harness.files(), { "a.txt": "one" });

  await harness.update("a", "four");
  await harness.projector.flush();
  assert.deepEqual(await harness.files(), { "a.txt": "four" });
});
