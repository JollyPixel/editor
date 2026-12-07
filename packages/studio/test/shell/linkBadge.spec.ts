// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { linkBadge } from "../../src/shell/linkBadge.ts";

describe("linkBadge", () => {
  test("names a known platform from the host, subdomains included", () => {
    assert.deepEqual(linkBadge("https://www.youtube.com/@castle"), {
      label: "YouTube",
      icon: "brand-youtube"
    });
    assert.deepEqual(linkBadge("https://youtu.be/abc"), {
      label: "YouTube",
      icon: "brand-youtube"
    });
    assert.deepEqual(linkBadge("https://twitter.com/castle"), {
      label: "X",
      icon: "brand-x"
    });
    assert.deepEqual(linkBadge("https://castle.itch.io/game"), {
      label: "itch.io",
      icon: "brand-itch"
    });
  });

  test("names any other website by its host, without www", () => {
    assert.deepEqual(linkBadge("https://www.castle.dev/about"), {
      label: "castle.dev",
      icon: "web"
    });
    assert.deepEqual(linkBadge("https://notyoutube.com/"), {
      label: "notyoutube.com",
      icon: "web"
    });
  });
});
