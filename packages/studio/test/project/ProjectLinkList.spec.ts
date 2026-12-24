// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  PROJECT_LINKS_MAX,
  PROJECT_LINK_MAX_LENGTH
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { ProjectLinkList } from "../../src/project/ProjectLinkList.ts";

describe("ProjectLinkList", () => {
  const list = ProjectLinkList.from(["https://x.com/castle"]);

  test("adds a typed address in its normalized form and removes it by its address", () => {
    for (const [text, address] of [
      ["  YouTube.com/@castle ", "https://youtube.com/@castle"],
      ["localhost:3000", "https://localhost:3000/"],
      ["castle.dev:8080/play", "https://castle.dev:8080/play"]
    ]) {
      const added = list.with(text);

      assert.deepEqual(added.toJSON(), ["https://x.com/castle", address]);
      assert.deepEqual(added.without("https://x.com/castle").toJSON(), [address]);
    }
    assert.deepEqual(list.toJSON(), ["https://x.com/castle"]);
  });

  test("refuses a listed address, other schemes, empty text and too long an address", () => {
    for (const text of [
      "X.com/castle",
      "   ",
      "data:text/html,castle",
      "mailto:castle@example.com",
      "ftp://example.com/",
      "https://",
      `https://example.com/${"a".repeat(PROJECT_LINK_MAX_LENGTH)}`
    ]) {
      assert.throws(() => list.with(text), RangeError, text);
    }
  });

  test("refuses an address past the limit", () => {
    const full = ProjectLinkList.from(Array.from(
      { length: PROJECT_LINKS_MAX },
      (_, index) => `https://castle.dev/${index}`
    ));

    assert.deepEqual([list.full, full.full], [false, true]);
    assert.throws(() => full.with("https://castle.dev/more"), RangeError);
  });
});
