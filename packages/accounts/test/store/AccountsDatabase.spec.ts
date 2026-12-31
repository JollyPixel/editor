// Import Node.js Dependencies
import { createHash } from "node:crypto";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  confirmed,
  RealmHarness,
  cookieHeaders,
  createDatabase,
  credentials
} from "../helpers/RealmHarness.ts";
import { tempFolder } from "../helpers/tempFolder.ts";
import {
  REALM_TABLES,
  SQL_SCHEMA
} from "#src/store/schema.ts";
import {
  Accounts,
  DEFAULT_SESSION_TTL_MS
} from "#src/node.ts";

describe("AccountsDatabase", () => {
  test("persists accounts and sessions to a file", async(t) => {
    const location = path.join(await tempFolder(t), "state", "accounts.db");

    const written = await Accounts.open({ location });
    const alice = await written.createOwner(credentials("Alice"));
    const { cookie } = written.openSession(alice.id, false);
    written[Symbol.dispose]();

    using reopened = await Accounts.open({ location });
    assert.deepEqual(reopened.signedIn(cookieHeaders(cookie)), alice);
  });

  test("forgets a realm from every table that names one", () => {
    using db = new DatabaseSync(":memory:");
    db.exec(SQL_SCHEMA);

    const tables = db.prepare(
      `SELECT tables.name FROM sqlite_master AS tables
       JOIN pragma_table_info(tables.name) AS columns
       WHERE tables.type = 'table' AND columns.name = 'realm_id'
       ORDER BY tables.name`
    ).all();

    assert.deepEqual(tables.map(({ name }) => name), [...REALM_TABLES]);
  });

  test("refuses a database written with an older schema, and reopens its own", () => {
    using sqlite = new DatabaseSync(":memory:");
    sqlite.exec("CREATE TABLE users (id TEXT PRIMARY KEY, role TEXT NOT NULL)");

    assert.throws(() => createDatabase(sqlite), /schema version 0 .* delete it/);
    sqlite.exec("DROP TABLE users");
    using database = createDatabase(sqlite);
    using _h = new RealmHarness(["Alice"], { database });

    assert.equal(createDatabase(sqlite).accounts.size, 1);
  });

  test("purges the expired sessions and invitations when another one is created", (t) => {
    t.mock.timers.enable({ apis: ["Date"] });
    using sqlite = new DatabaseSync(":memory:");
    using h = new RealmHarness(["Alice"], { database: createDatabase(sqlite) });
    const [alice] = h.ids;
    const accounts = new Accounts({ database: h.database });

    for (const [table, create] of [
      ["sessions", () => accounts.openSession(alice, false)],
      ["invitations", () => h.realm.invitations.create(alice, { role: "member" }, confirmed)]
    ] as const) {
      create();
      create();
      assert.equal(sqlite.prepare(`SELECT * FROM ${table}`).all().length, 2, table);
      t.mock.timers.tick(DEFAULT_SESSION_TTL_MS);
      create();
      assert.equal(sqlite.prepare(`SELECT * FROM ${table}`).all().length, 1, table);
    }
  });

  test("stores the digest of a session, an agent token and an invitation, never their value", () => {
    using sqlite = new DatabaseSync(":memory:");
    using h = new RealmHarness(["Alice"], { database: createDatabase(sqlite) });
    const [alice] = h.ids;
    const { cookie = "" } = cookieHeaders(
      new Accounts({ database: h.database }).openSession(alice, false).cookie
    );

    for (const [table, value] of [
      ["sessions", cookie.split("=")[1]],
      ["agent_tokens", h.realm.agentTokens.create({ ownerId: alice }, confirmed).value],
      ["invitations", h.realm.invitations.create(alice, { role: "member" }, confirmed).token]
    ]) {
      const [row, ...others] = sqlite.prepare(`SELECT * FROM ${table}`).all();

      assert.equal(others.length, 0, table);
      assert.deepEqual(
        Buffer.from(row.token_hash as Uint8Array),
        createHash("sha256").update(value).digest(),
        table
      );
      assert.ok(!Object.values(row).some((column) => String(column).includes(value)), table);
    }
  });
});
