// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { linkBadge } from "../../src/shell/linkBadge.ts";

describe("linkBadge", () => {
  test("names a known platform from the host, subdomains included, any other by its host", () => {
    for (const [url, label, icon] of [
      ["https://www.youtube.com/@castle", "YouTube", "brand-youtube"],
      ["https://youtu.be/abc", "YouTube", "brand-youtube"],
      ["https://twitter.com/castle", "X", "brand-x"],
      ["https://castle.itch.io/game", "itch.io", "brand-itch"],
      ["https://www.castle.dev/about", "castle.dev", "web"],
      ["https://notyoutube.com/", "notyoutube.com", "web"]
    ]) {
      assert.deepEqual(linkBadge(url), { label, icon }, url);
    }
  });
});
