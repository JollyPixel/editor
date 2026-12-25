// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { deleteDB } from "idb";

// Import Internal Dependencies
import { PendingOutboxes } from "#src/lease/outbox/PendingOutboxes.ts";

// CONSTANTS
const kDatabaseName = "jolly-pixel:pending-changes";

async function page(): Promise<PendingOutboxes> {
  const outboxes = await PendingOutboxes.open();
  assert.ok(outboxes);

  return outboxes;
}

function command(
  seq: number
) {
  return {
    clientId: "A",
    seq,
    timestamp: 0
  };
}

test("PendingOutboxes hands a later page, once and in order, what a closed page still kept", async() => {
  await deleteDB(kDatabaseName);
  const closed = await page();
  const room = closed.open("pixelart:tex");
  const [first, second, updated] = [command(1), command(2), command(3)];
  for (const kept of [first, second, updated]) {
    room.keep(kept);
  }
  closed.open("voxelmap:map").keep(command(9));
  room.drop(first);
  assert.deepEqual(closed.open("pixelart:tex").restore(), [second, updated]);
  updated.seq = 4;
  room.keep(updated);
  updated.seq = 8;
  await closed.close();

  const later = await page();
  assert.deepEqual(later.open("pixelart:tex").restore(), [command(2), command(4)]);
  assert.deepEqual((await page()).open("pixelart:tex").restore(), []);

  await deleteDB(kDatabaseName);
  assert.deepEqual((await page()).open("pixelart:tex").restore(), []);
});
