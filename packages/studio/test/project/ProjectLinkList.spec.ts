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

function fullList(): ProjectLinkList {
  return ProjectLinkList.from(Array.from(
    { length: PROJECT_LINKS_MAX },
    (_, index) => `https://castle.dev/${index}`
  ));
}

describe("ProjectLinkList", () => {
  test("adds a typed address in its normalized form, leaving the list unchanged", () => {
    const list = ProjectLinkList.from(["https://x.com/castle"]);

    const added = list.with("  YouTube.com/@castle ");

    assert.deepEqual(added.toJSON(), [
      "https://x.com/castle",
      "https://youtube.com/@castle"
    ]);
    assert.deepEqual(list.toJSON(), ["https://x.com/castle"]);
  });

  test("reads a host and port typed without a scheme as a web address", () => {
    const list = ProjectLinkList.from([]);

    assert.deepEqual(list.with("localhost:3000").toJSON(), ["https://localhost:3000/"]);
    assert.deepEqual(list.with("castle.dev:8080/play").toJSON(), ["https://castle.dev:8080/play"]);
  });

  test("refuses other schemes, empty text and addresses over the length limit", () => {
    const list = ProjectLinkList.from([]);

    for (const text of [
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

  test("refuses a listed address and one past the limit", () => {
    const list = ProjectLinkList.from(["https://x.com/castle"]);

    assert.throws(() => list.with("X.com/castle"), RangeError);
    assert.equal(fullList().full, true);
    assert.throws(() => fullList().with("https://castle.dev/more"), RangeError);
  });

  test("removes a link by its address", () => {
    const list = ProjectLinkList.from([
      "https://x.com/castle",
      "https://castle.dev/"
    ]);

    assert.deepEqual(list.without("https://x.com/castle").toJSON(), ["https://castle.dev/"]);
  });
});
