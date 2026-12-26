// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { NextPath } from "../../src/index.ts";

describe("NextPath", () => {
  test("keeps a path on the same site and turns anything else into the home page", () => {
    for (const value of ["/projects/?tab=1", "/"]) {
      assert.equal(NextPath.parse(value).value, value);
    }
    for (const value of [
      "//evil.example/",
      "/\\evil.example/",
      "https://evil.example/",
      "projects/",
      "/a\nb",
      "/a\tb",
      "/a\u007Fb",
      "",
      undefined,
      ["/projects/"]
    ]) {
      assert.equal(NextPath.parse(value).value, "/", String(value));
    }
  });

  test("names the project a path leads to, with the invitation it carries", () => {
    for (const [value, projectPrefix, invitationToken] of [
      ["/p/demo/scene?invitation=abc", "/p/demo/", "abc"],
      ["/p/My_demo-2.0/", "/p/My_demo-2.0/", null],
      ["/p/demo/?invitation=", "/p/demo/", null],
      ["/projects/?invitation=abc", null, null],
      ["/p/demo", null, null],
      ["/p/../", null, null],
      ["/p/%2e%2e/", null, null],
      ["/p/x\\..\\..\\admin/", null, null],
      ["/p/.demo/", null, null],
      ["/p/de mo/", null, null]
    ] as const) {
      const next = NextPath.parse(value);

      assert.equal(next.projectPrefix, projectPrefix, value);
      assert.equal(next.invitationToken, invitationToken, value);
    }
  });
});
