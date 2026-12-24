// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  COLLISION_LAYER_COUNT,
  LAYER_NAME_MAX_LENGTH,
  PROJECT_LINKS_MAX,
  PROJECT_LINK_MAX_LENGTH,
  RENDER_LAYER_COUNT,
  layersSectionSchema,
  linksSectionSchema
} from "#src/project/ProjectSections.ts";

describe("linksSectionSchema", () => {
  test("accepts http and https links in their normalized form", () => {
    assert.deepEqual(
      linksSectionSchema.parse(["https://X.com/jollypixel", "http://localhost:3000"]),
      ["https://x.com/jollypixel", "http://localhost:3000/"]
    );
  });

  test("refuses other protocols, a link listed twice, too many links and too long ones", () => {
    for (const links of [
      ["data:text/html,hello"],
      ["ftp://example.com/"],
      ["file:///etc/hosts"],
      ["example.com"],
      ["https://x.com/castle", "https://X.com/castle"],
      Array.from({ length: PROJECT_LINKS_MAX + 1 }, (_, index) => `https://example.com/${index}`),
      [`https://example.com/${"a".repeat(PROJECT_LINK_MAX_LENGTH)}`]
    ]) {
      assert.equal(linksSectionSchema.safeParse(links).success, false, links[0]);
    }
  });
});

describe("layersSectionSchema", () => {
  test("keeps each layer's name at its index, trimmed", () => {
    assert.deepEqual(
      layersSectionSchema.parse({
        render: [" World ", "", "UI"],
        collision: ["Players"]
      }),
      {
        render: ["World", "", "UI"],
        collision: ["Players"]
      }
    );
  });

  test("refuses more names than layers and names longer than the limit", () => {
    for (const [layers, names] of [
      ["render", Array.from({ length: RENDER_LAYER_COUNT + 1 }, () => "")],
      ["collision", Array.from({ length: COLLISION_LAYER_COUNT + 1 }, () => "")],
      ["render", ["x".repeat(LAYER_NAME_MAX_LENGTH + 1)]]
    ] as const) {
      const { success } = layersSectionSchema.safeParse({
        render: [],
        collision: [],
        [layers]: names
      });

      assert.equal(success, false, `${names.length} ${layers} names`);
    }
  });
});
