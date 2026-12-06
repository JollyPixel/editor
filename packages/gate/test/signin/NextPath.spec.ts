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
    for (const [value, expected] of [
      ["/projects/?tab=1", "/projects/?tab=1"],
      ["/", "/"],
      ["//evil.example/", "/"],
      ["/\\evil.example/", "/"],
      ["https://evil.example/", "/"],
      ["projects/", "/"],
      ["/a\nb", "/"],
      ["/a\u007Fb", "/"],
      ["", "/"],
      [undefined, "/"],
      [["/projects/"], "/"]
    ] as const) {
      assert.equal(NextPath.parse(value).value, expected, String(value));
    }
  });

  test("names the project a path leads to, with the invitation it carries", () => {
    const invited = NextPath.parse("/p/demo/scene?invitation=abc");
    const project = NextPath.parse("/p/demo/");
    const outside = NextPath.parse("/projects/?invitation=abc");

    assert.equal(invited.projectPrefix, "/p/demo/");
    assert.equal(invited.invitationToken, "abc");
    assert.equal(project.projectPrefix, "/p/demo/");
    assert.equal(project.invitationToken, null);
    assert.equal(NextPath.parse("/p/demo/?invitation=").invitationToken, null);
    assert.equal(outside.projectPrefix, null);
    assert.equal(outside.invitationToken, null);
    assert.equal(NextPath.parse("/p/demo").projectPrefix, null);
  });

  test("names no project for a slug the studio would not give, such as a dot segment", () => {
    for (const value of ["/p/../", "/p/%2e%2e/", "/p/x\\..\\..\\admin/", "/p/.demo/", "/p/de mo/"]) {
      assert.equal(NextPath.parse(value).projectPrefix, null, value);
    }
    assert.equal(NextPath.parse("/p/My_demo-2.0/").projectPrefix, "/p/My_demo-2.0/");
  });
});
