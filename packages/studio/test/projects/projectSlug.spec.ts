// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { projectRefSchema } from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  slugFromArchive,
  slugProblem
} from "../../src/projects/projectSlug.ts";

describe("slugFromArchive", () => {
  const cases = [
    ["castle.zip", "castle"],
    ["Space Truckers v2.zip", "Space-Truckers-v2"],
    ["Été (final).ZIP", "Ete-final"],
    ["--draft.zip", "draft"],
    ["notes.v1.zip", "notes.v1"]
  ] as const;

  for (const [fileName, slug] of cases) {
    test(`names "${fileName}" "${slug}"`, () => {
      assert.equal(slugFromArchive(fileName), slug);
    });
  }

  test("cuts a long name to a slug the server accepts", () => {
    const slug = slugFromArchive(`${"a".repeat(63)} b.zip`);

    assert.equal(slug, "a".repeat(63));
    assert.ok(projectRefSchema.safeParse({ slug }).success);
  });
});

describe("slugProblem", () => {
  test("accepts a free, well-formed slug", () => {
    assert.equal(slugProblem("moon", ["sun"]), null);
  });

  for (const slug of [".hidden", "two words", "a".repeat(65)]) {
    test(`refuses the malformed slug "${slug.slice(0, 12)}"`, () => {
      assert.match(slugProblem(slug, []) ?? "", /^Use up to 64 letters/);
    });
  }

  test("refuses a slug another project already uses", () => {
    assert.equal(
      slugProblem("sun", ["sun"]),
      "A project is already named \"sun\"."
    );
  });
});
