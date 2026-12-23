// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  matchRenames,
  type RenameMatch
} from "#src/storage/reconcile/index.ts";

type Files = Record<string, string>;

interface MatchCase {
  readonly title: string;
  readonly before: Files;
  readonly after: Files;
  readonly expected: Partial<RenameMatch>;
}

// CONSTANTS
const kCases: MatchCase[] = [
  {
    title: "reports nothing when the states agree",
    before: { "a.png": "h1" },
    after: { "a.png": "h1" },
    expected: {}
  },
  {
    title: "a content change at a stable path is an update",
    before: { "a.png": "h1" },
    after: { "a.png": "h2" },
    expected: {
      updated: [{ id: "a.png", kind: "pixelart", path: "a.png", hash: "h2" }]
    }
  },
  {
    title: "an unambiguous move is a rename that keeps the kind",
    before: { "a.png": "h1" },
    after: { "b.png": "h1" },
    expected: {
      renamed: [{
        id: "a.png",
        kind: "pixelart",
        from: "a.png",
        to: "b.png",
        hash: "h1"
      }]
    }
  },
  {
    title: "two identical files moved at once are deletes and creates, sorted by path",
    before: { "b.png": "h1", "a.png": "h1" },
    after: { "d.png": "h1", "c.png": "h1" },
    expected: {
      created: [{ path: "c.png", hash: "h1" }, { path: "d.png", hash: "h1" }],
      deleted: [
        { id: "a.png", kind: "pixelart", path: "a.png" },
        { id: "b.png", kind: "pixelart", path: "b.png" }
      ]
    }
  },
  {
    title: "one source matched by two targets stays ambiguous",
    before: { "a.png": "h1" },
    after: { "b.png": "h1", "c.png": "h1" },
    expected: {
      created: [{ path: "b.png", hash: "h1" }, { path: "c.png", hash: "h1" }],
      deleted: [{ id: "a.png", kind: "pixelart", path: "a.png" }]
    }
  },
  {
    title: "two sources matched by one target stay ambiguous",
    before: { "a.png": "h1", "b.png": "h1" },
    after: { "c.png": "h1" },
    expected: {
      created: [{ path: "c.png", hash: "h1" }],
      deleted: [
        { id: "a.png", kind: "pixelart", path: "a.png" },
        { id: "b.png", kind: "pixelart", path: "b.png" }
      ]
    }
  },
  {
    title: "a copy is a create, not a rename",
    before: { "a.png": "h1" },
    after: { "a.png": "h1", "copy.png": "h1" },
    expected: {
      created: [{ path: "copy.png", hash: "h1" }]
    }
  },
  {
    title: "a rename plus an edit is a delete plus a create",
    before: { "a.png": "h1" },
    after: { "b.png": "h2" },
    expected: {
      created: [{ path: "b.png", hash: "h2" }],
      deleted: [{ id: "a.png", kind: "pixelart", path: "a.png" }]
    }
  }
];

describe("matchRenames", () => {
  for (const { title, before, after, expected } of kCases) {
    test(title, () => {
      const projected = Object.entries(before).map(([path, hash]) => {
        return { id: path, path, kind: "pixelart", hash };
      });
      const observed = Object.entries(after).map(([path, hash]) => {
        return { path, hash };
      });

      assert.deepEqual(matchRenames(projected, observed), {
        renamed: [],
        updated: [],
        created: [],
        deleted: [],
        ...expected
      });
    });
  }
});
