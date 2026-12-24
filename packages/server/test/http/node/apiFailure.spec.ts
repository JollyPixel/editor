// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { apiFailure } from "#src/http/node/apiFailure.ts";

describe("apiFailure", () => {
  test("maps the client errors of the HTTP layer and leaves a server error unmapped", () => {
    for (const [statusCode, code] of [
      [400, "invalid-request"],
      [413, "payload-too-large"],
      [500, undefined],
      [undefined, undefined]
    ] as const) {
      const failure = apiFailure(Object.assign(new Error("failed"), { statusCode }), []);

      assert.equal(failure?.code, code, String(statusCode));
      assert.equal(failure?.status, code && statusCode);
    }
  });
});
