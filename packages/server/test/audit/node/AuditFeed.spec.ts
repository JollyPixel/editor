// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Member } from "@jolly-pixel/accounts";

// Import Internal Dependencies
import { accountEntry } from "#src/audit/node/AuditEntry.ts";
import {
  ADMIN,
  AUDITOR,
  FeedHarness,
  MINUTE
} from "../../helpers/FeedHarness.ts";

describe("AuditFeed", () => {
  test("pages newest first without losing a row, looking each actor up once a page", async() => {
    using harness = await FeedHarness.open();
    const expected: string[] = [];
    for (let minute = 0; minute < 5; minute++) {
      harness.edits("alice", `map-${minute}`, [minute, minute]);
      harness.settings("bob", minute);
      expected.unshift("Bob settings", `Alice map-${minute} ${minute}-${minute}`);
    }

    const pages: string[][] = [];
    let cursor: string | undefined;
    do {
      pages.push(harness.page({ limit: 3, cursor }));
      cursor = harness.feed.page(ADMIN, { limit: 3, cursor }).next ?? undefined;
    }
    while (cursor !== undefined);

    assert.deepEqual(pages.map((page) => page.length), [3, 3, 3, 1]);
    assert.deepEqual(pages.flat(), expected);

    harness.accountLookups.length = 0;
    harness.feed.page(ADMIN, {});
    assert.deepEqual(harness.accountLookups.toSorted(), ["alice", "bob"]);
  });

  test("shows account rows and their actors to admins only, and filters rows", async() => {
    using harness = await FeedHarness.open();
    harness.record(accountEntry({
      type: "role-changed",
      actorId: "carol",
      accountId: "bob",
      username: "Bob",
      from: "member",
      to: "spectator"
    }));
    harness.edits("bob", "map", [1, 4]);
    harness.edits("alice", "sky", [6, 6]);

    function actors(
      viewer: Member
    ): string[] {
      return harness.feed.actors(viewer).map(({ key }) => key);
    }

    assert.equal(harness.page({ category: "accounts" }, ADMIN).length, 1);
    assert.deepEqual(harness.page({ category: "accounts" }), []);
    assert.deepEqual(actors(ADMIN), ["user:alice", "user:bob", "user:carol"]);
    assert.deepEqual(actors(AUDITOR), ["user:alice", "user:bob"]);
    assert.deepEqual(harness.page({ actor: "user:bob" }), ["Bob map 1-4"]);
    assert.deepEqual(harness.page({ asset: "sky" }), ["Alice sky 6-6"]);
    assert.deepEqual(harness.page({ from: 2 * MINUTE, to: 3 * MINUTE }), ["Bob map 1-4"]);
    assert.throws(() => harness.feed.export({ ...AUDITOR, role: "nobody" }, {}));
  });

  test("names golems, share guests, removed accounts and system sources, each once", async() => {
    using harness = await FeedHarness.open();
    for (const actorId of ["agent:builder", "agent:gone", "carol", "carol", "share:link"]) {
      harness.edits(actorId, "map", [0, 0]);
    }
    harness.record({
      type: "asset",
      at: 4 * MINUTE,
      actor: {
        type: "system",
        source: "fs-watcher"
      },
      assetId: "gone",
      action: "deleted",
      path: "old.voxelmap.json"
    });

    assert.deepEqual(
      harness.feed.actors(ADMIN).map(({ key, id, name, kind }) => [key, id, name, kind]),
      [
        ["user:agent:builder", "agent:builder", "Builder (Bob)", "agent"],
        ["user:agent:gone", "agent:gone", "Deleted golem", "deleted"],
        ["user:carol", "carol", "Deleted user", "deleted"],
        ["system:fs-watcher", null, "Files on disk", "system"],
        ["user:share:link", null, "Share link guest", "share"]
      ]
    );
    const [deleted] = harness.feed.page(ADMIN, { category: "structure" }).rows;
    assert.ok(deleted.type === "asset");
    assert.deepEqual(deleted.asset, {
      id: "gone",
      path: "old.voxelmap.json"
    });
  });

  test("points an edit run at its history versions only once both ends are kept apart", async() => {
    using harness = await FeedHarness.open();
    harness.edits("alice", "map", [0, 0], { from: 3, to: 9 });
    harness.edits("alice", "map", [1, 1], { from: 9, to: 9 });
    harness.edits("alice", "map", [2, 2], { from: 9, to: null });

    const versions = harness.feed.page(ADMIN, {}).rows
      .map((row) => (row.type === "edits" ? row.versions : undefined));

    assert.deepEqual(versions, [null, null, {
      from: "history/3",
      to: "history/9"
    }]);
  });

  test("exports the filtered rows as CSV, neutralizing cells a spreadsheet would run", async() => {
    using harness = await FeedHarness.open();
    const at = 2 * MINUTE;
    const actor = {
      type: "user",
      id: "bob"
    } as const;
    harness.edits("alice", "=cmd", [0, 1]);
    harness.record(
      {
        type: "tag",
        at,
        actor,
        assetId: "map",
        action: "created",
        name: "v1",
        message: "=HYPERLINK(\"x\"), done"
      },
      {
        type: "asset",
        at,
        actor,
        assetId: "gone",
        action: "renamed",
        path: "new.bin",
        previousPath: "-old.bin"
      },
      {
        type: "folder",
        at,
        actor,
        action: "moved",
        path: "levels",
        previousPath: "maps"
      },
      accountEntry({
        type: "share-link-created",
        actorId: "bob",
        linkId: "secret-link",
        assetId: "map"
      }, at)
    );
    harness.settings("bob", 2);
    harness.settings("bob", 3);

    const csv = [...harness.feed.export(ADMIN, { to: at })].join("");

    const minutes = ["00", "01", "02"].map((minute) => `1970-01-01T00:${minute}:00.000Z`);
    const bob = `${minutes[2]},${minutes[2]},Bob,user`;
    assert.equal(csv, [
      "Started,Ended,Actor,Actor kind,Category,Event,Asset,Details",
      `${bob},settings,settings kinds,,"{""before"":{},""after"":{}}"`,
      `${bob},accounts,account share-link-created,,"${[
        "{\"\"type\"\":\"\"share-link-created\"\"",
        "\"\"asset\"\":{\"\"id\"\":\"\"map\"\"",
        "\"\"path\"\":\"\"map.voxelmap.json\"\"}}"
      ].join(",")}"`,
      `${bob},structure,folder moved,,maps -> levels`,
      `${bob},structure,asset renamed,new.bin,'-old.bin`,
      `${bob},structure,tag created,map.voxelmap.json,"v1: =HYPERLINK(""x""), done"`,
      `${minutes[0]},${minutes[1]},Alice,user,edits,edits,'=cmd.voxelmap.json,1 edit`,
      ""
    ].join("\r\n"));
  });
});
