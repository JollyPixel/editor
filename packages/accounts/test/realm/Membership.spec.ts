// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Membership } from "#src/realm/Membership.ts";

describe("Membership", () => {
  test("transitions copy without touching the original", () => {
    const request = Membership.request("realm", "a1", "spectator");

    const approved = request.approved("member").withRole("admin");

    assert.deepEqual(approved, Membership.active("realm", "a1", "admin"));
    assert.deepEqual(
      [request.role, request.pending],
      ["spectator", true]
    );
  });
});
