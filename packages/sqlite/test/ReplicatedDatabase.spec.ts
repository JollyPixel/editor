// Import Node.js Dependencies
import fs from "node:fs/promises";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";

// Import Internal Dependencies
import {
  restoredNotes,
  site,
  write
} from "./helpers/replicatedSite.ts";

describe("ReplicatedDatabase", () => {
  test("syncs by itself, and uploads nothing while nothing changes", async(t) => {
    const { client, open } = await site(t);
    await using replicated = await open({ syncIntervalMs: 5 });
    write(replicated, "a");
    while (client.uploadedBytes === 0) {
      await sleep(5);
    }
    await replicated.sync();

    const { uploadedBytes } = client;
    await sleep(50);

    assert.equal(client.uploadedBytes, uploadedBytes);
  });

  test("uploads only what changed after it opens again", async(t) => {
    const { client, open } = await site(t);
    {
      await using replicated = await open();
      write(replicated, "large", 512 * 1024);
    }
    client.uploadedBytes = 0;

    {
      await using replicated = await open();
      write(replicated, "small");
    }

    assert.ok(client.uploadedBytes < 64 * 1024, String(client.uploadedBytes));
    assert.deepEqual(await restoredNotes(t, client), ["large", "small"]);
  });

  test("bounds its WAL without uploading the whole database again", async(t) => {
    const { client, location, open } = await site(t);
    await using replicated = await open();
    write(replicated, "large", 9 * 1024 * 1024);
    await replicated.sync();

    assert.equal((await fs.stat(`${location}-wal`)).size, 0);
    client.uploadedBytes = 0;
    write(replicated, "small");
    await replicated.sync();

    assert.ok(client.uploadedBytes < 64 * 1024, String(client.uploadedBytes));
    assert.deepEqual(await restoredNotes(t, client), ["large", "small"]);
  });

  test("leaves its WAL alone when a write lands before the checkpoint", async(t) => {
    const { client, location, open } = await site(t);
    await using replicated = await open();
    write(replicated, "large", 9 * 1024 * 1024);
    let writes = 0;
    client.onWrite = () => {
      writes++;
      write(replicated, `during-${writes}`);
    };
    await replicated.sync();
    client.onWrite = () => undefined;

    assert.ok((await fs.stat(`${location}-wal`)).size > 0);
    await replicated.sync();
    assert.equal((await fs.stat(`${location}-wal`)).size, 0);
    assert.deepEqual(
      await restoredNotes(t, client),
      ["large", ...Array.from({ length: writes }, (_, index) => `during-${index + 1}`)]
    );
  });

  test("reports an outage once, then uploads what it missed", async(t) => {
    const { client, open } = await site(t);
    const errors: unknown[] = [];
    await using replicated = await open({
      syncIntervalMs: 2,
      onError: (error) => errors.push(error)
    });
    await replicated.sync();
    client.isDown = true;
    write(replicated, "a");
    await sleep(60);
    write(replicated, "b");
    await assert.rejects(replicated.sync(), /replica is down/);
    client.isDown = false;
    await replicated.sync();

    assert.equal(errors.length, 1);
    assert.deepEqual(await restoredNotes(t, client), ["a", "b"]);
  });

  test("closes within its limit when the replica does not answer", async(t) => {
    const { client, open } = await site(t);
    const errors: unknown[] = [];
    const replicated = await open({
      closeTimeoutMs: 20,
      onError: (error) => errors.push(error)
    });
    write(replicated, "a");
    const answer = Promise.withResolvers<void>();
    client.onWrite = () => answer.promise;

    await Promise.all([
      replicated[Symbol.asyncDispose](),
      replicated[Symbol.asyncDispose]()
    ]);
    answer.resolve();

    assert.equal(replicated.database.isOpen, false);
    assert.match(String(errors), /closed before its last changes were replicated/);
  });

  test("replaces its small files with compacted ones and one snapshot", async(t) => {
    const { client, open } = await site(t);
    t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
    await using replicated = await open();
    for (const name of ["a", "b", "c"]) {
      write(replicated, name);
      await replicated.sync();
    }
    assert.deepEqual(client.levels(), [0, 0, 0]);

    t.mock.timers.tick(6 * 60_000);
    await replicated.sync();
    assert.deepEqual(client.levels(), [0, 1, 9]);

    t.mock.timers.tick(25 * 60 * 60_000);
    const { uploadedBytes } = client;
    await replicated.sync();
    assert.equal(client.uploadedBytes, uploadedBytes);

    write(replicated, "d");
    await replicated.sync();
    assert.equal(client.levels().filter((level) => level === 9).length, 1);
    assert.deepEqual(await restoredNotes(t, client), ["a", "b", "c", "d"]);
  });

  test("keeps uploading when the replica refuses to drop its older files", async(t) => {
    const { client, open } = await site(t);
    t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
    const errors: unknown[] = [];
    await using replicated = await open({
      onError: (error) => errors.push(error)
    });
    for (const name of ["a", "b"]) {
      write(replicated, name);
      await replicated.sync();
    }
    t.mock.method(client, "deleteLtxFiles", async() => {
      throw new Error("access denied");
    });

    for (const name of ["c", "d"]) {
      t.mock.timers.tick(6 * 60_000);
      write(replicated, name);
      await replicated.sync();
    }

    assert.equal(errors.length, 1);
    assert.match(String(errors), /were not compacted/);
    assert.deepEqual(await restoredNotes(t, client), ["a", "b", "c", "d"]);
  });
});
