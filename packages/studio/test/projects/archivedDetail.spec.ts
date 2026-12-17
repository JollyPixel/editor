// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { archivedDetail } from "../../src/projects/page/archivedDetail.ts";

// CONSTANTS
const kArchive = {
  id: "7f1f0f0e-6f0d-4c38-9d1c-2f6a3f1f7a10",
  slug: "castle",
  archivedAt: "2026-12-17T12:00:00.000Z"
};

describe("archivedDetail", () => {
  test("tells an archived project from a deleted one and when that one goes", () => {
    assert.equal(
      archivedDetail({ ...kArchive, expiresAt: null }),
      "Archived Dec 17, 2026"
    );
    assert.equal(
      archivedDetail({ ...kArchive, expiresAt: "2027-01-16T12:00:00.000Z" }),
      "Deleted, kept until Jan 16, 2027"
    );
  });
});
