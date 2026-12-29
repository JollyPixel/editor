// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  notes,
  restoredNotes,
  site,
  write
} from "./helpers/replicatedSite.ts";
import { SqliteDatabase } from "#src/index.ts";

describe("ReplicatedDatabase.open", () => {
  test("restores a missing database from what the closed one replicated", async(t) => {
    const { client, open } = await site(t);
    {
      await using replicated = await open();
      write(replicated, "synced");
      await replicated.sync();
      write(replicated, "last");
    }

    assert.deepEqual(await restoredNotes(t, client), ["synced", "last"]);
  });

  test("sets a database behind its replica aside, and takes the replica", async(t) => {
    const { client, location, open } = await site(t);
    {
      await using replicated = await open();
      write(replicated, "a");
    }
    const older = await site(t, client);
    await fs.cp(path.dirname(location), path.dirname(older.location), { recursive: true });
    {
      await using replicated = await open();
      write(replicated, "b");
    }

    await using replicated = await older.open();

    assert.deepEqual(notes(replicated.database), ["a", "b"]);
    assert.ok(replicated.setAside !== null);
    using kept = await SqliteDatabase.open(
      path.join(replicated.setAside, path.basename(older.location))
    );
    assert.deepEqual(notes(kept), ["a"]);
  });

  test("keeps the local database when its replica was emptied", async(t) => {
    const { client, open } = await site(t);
    {
      await using replicated = await open();
      write(replicated, "a");
      await replicated.sync();
      write(replicated, "b");
    }
    await client.deleteAll();

    {
      await using replicated = await open();
      assert.equal(replicated.setAside, null);
      write(replicated, "c");
    }

    assert.deepEqual(await restoredNotes(t, client), ["a", "b", "c"]);
  });

  test("does not open, nor create a database, when the replica cannot be read", async(t) => {
    const { client, location, open } = await site(t);
    client.isDown = true;

    await assert.rejects(open(), /replica is down/);

    await assert.rejects(fs.stat(location), { code: "ENOENT" });
  });
});
