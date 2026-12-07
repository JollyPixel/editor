// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  PROJECT_LINKS_MAX,
  PROJECT_LINK_MAX_LENGTH,
  linksSectionSchema
} from "#src/project/ProjectSections.ts";

describe("linksSectionSchema", () => {
  test("accepts http and https links in their normalized form", () => {
    assert.deepEqual(
      linksSectionSchema.parse([
        "https://X.com/jollypixel",
        "http://localhost:3000"
      ]),
      [
        "https://x.com/jollypixel",
        "http://localhost:3000/"
      ]
    );
  });

  test("refuses links that are not http or https", () => {
    for (const link of [
      "data:text/html,hello",
      "ftp://example.com/",
      "file:///etc/hosts",
      "example.com"
    ]) {
      assert.equal(linksSectionSchema.safeParse([link]).success, false, link);
    }
  });

  test("refuses a link listed twice, even written differently", () => {
    assert.equal(
      linksSectionSchema.safeParse(["https://x.com/castle", "https://X.com/castle"]).success,
      false
    );
  });

  test("refuses more links than the limit and links longer than the limit", () => {
    const tooMany = Array.from(
      { length: PROJECT_LINKS_MAX + 1 },
      (_, index) => `https://example.com/${index}`
    );
    const tooLong = `https://example.com/${"a".repeat(PROJECT_LINK_MAX_LENGTH)}`;

    assert.equal(linksSectionSchema.safeParse(tooMany).success, false);
    assert.equal(linksSectionSchema.safeParse([tooLong]).success, false);
  });
});
