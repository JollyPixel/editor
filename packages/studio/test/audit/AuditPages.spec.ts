// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  AuditPage,
  AuditQuery,
  AuditRow
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { AuditPages } from "../../src/audit/AuditPages.ts";
import { auditRow } from "../helpers/auditRow.ts";

function row(
  at: number
): AuditRow {
  return auditRow({
    type: "folder",
    action: "created",
    at,
    path: "art"
  });
}

function pendingPages() {
  const queries: AuditQuery[] = [];
  const replies: PromiseWithResolvers<AuditPage>[] = [];
  const pages = new AuditPages({
    page: (query = {}) => {
      queries.push(query);
      const reply = Promise.withResolvers<AuditPage>();
      replies.push(reply);

      return reply.promise;
    },
    actors: async() => [row(1).actor],
    export: () => Promise.reject(new Error("no export in this fake"))
  });

  return { pages, queries, replies };
}

describe("AuditPages", () => {
  test("keeps the rows of the newest filter when an older reply lands last", async() => {
    const { pages, queries, replies } = pendingPages();

    const older = pages.filter({ actor: "alice-id" });
    const newer = pages.filter({ actor: "bob-id" });
    replies[1].resolve({ rows: [row(2)], next: null });
    await newer;
    assert.equal(pages.loading, true);
    replies[0].resolve({ rows: [row(1)], next: "cursor" });
    await older;

    assert.equal(queries[1].actor, "bob-id");
    assert.deepEqual(pages.rows, [row(2)]);
    assert.equal(pages.hasMore, false);
    assert.equal(pages.loading, false);
  });

  test("shows the newest failure and ignores one a newer request replaced", async() => {
    const { pages, replies } = pendingPages();

    const older = pages.reload();
    const newer = pages.reload();
    replies[0].reject(new Error("stale"));
    await older;
    assert.equal(pages.error, null);
    replies[1].reject(new Error("audit refused"));
    await newer;

    assert.equal(pages.error, "audit refused");
  });

  test("appends the next page to the rows it has, and asks for none past the last", async() => {
    const { pages, queries, replies } = pendingPages();

    const first = pages.refresh();
    replies[0].resolve({ rows: [row(2)], next: "cursor" });
    await first;
    const more = pages.more();
    replies[1].resolve({ rows: [row(1)], next: null });
    await more;
    await pages.more();

    assert.deepEqual(pages.actors, [row(1).actor]);
    assert.deepEqual(queries.map((query) => query.cursor), [undefined, "cursor"]);
    assert.deepEqual(pages.rows, [row(2), row(1)]);
  });
});
