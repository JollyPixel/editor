// Import Node.js Dependencies
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SqliteDatabase } from "@jolly-pixel/sqlite";

// Import Internal Dependencies
import {
  IdentityStore,
  type ExternalIdentity
} from "../../src/index.ts";

// CONSTANTS
const kAda = { id: "a1", username: "Ada" };

function identity(
  provider: string,
  subject: string,
  verifiedEmails: string[]
): ExternalIdentity {
  return { provider, subject, verifiedEmails, suggestedUsername: "" };
}

describe("IdentityStore", () => {
  test("links by email only when the email leads to a single account", async() => {
    using store = await IdentityStore.open();
    store.link(identity("github", "1", ["ada@example.com", "shared@example.com"]), kAda);
    store.link(identity("google", "g1", ["ada@example.com"]), kAda);
    store.link(identity("github", "2", ["shared@example.com"]), { id: "b2", username: "Bob" });

    assert.deepEqual(store.findByEmail(["ada@example.com"]), kAda);
    assert.equal(store.findByEmail(["shared@example.com"]), null);
    assert.equal(store.findByEmail([]), null);
  });

  test("keeps links on disk, refreshes their emails and forgets a removed account", async(t) => {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), "gate-"));
    t.after(() => fs.rm(folder, { recursive: true, force: true }));
    const location = path.join(folder, "state", "identities.db");
    {
      using store = await IdentityStore.open(location);
      store.link(identity("github", "1", ["old@example.com"]), { id: "z9", username: "Zed" });
      store.link(identity("github", "1", ["new@example.com"]), kAda);
    }

    using store = await IdentityStore.open(location);

    if (process.platform !== "win32") {
      assert.equal((await fs.stat(location)).mode & 0o777, 0o600);
    }
    assert.deepEqual(store.find({ provider: "github", subject: "1" }), kAda);
    assert.equal(store.findByEmail(["old@example.com"]), null);
    assert.deepEqual(store.findByEmail(["new@example.com"]), kAda);
    store.forget("a1");
    assert.equal(store.find({ provider: "github", subject: "1" }), null);
    assert.equal(store.findByEmail(["new@example.com"]), null);
  });

  test("refuses a database written by another schema version", async() => {
    using db = await SqliteDatabase.open();
    db.exec("PRAGMA user_version = 2");

    assert.throws(() => new IdentityStore(db), /schema version 2, expected 1/);
  });
});
