// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { isApplePlatform } from "../src/platform.ts";
import { mockPlatform } from "./helpers/globals.ts";

for (const [platform, expected] of [
  ["MacIntel", true],
  ["iPhone", true],
  ["iPad", true],
  ["Win32", false],
  ["Linux x86_64", false]
] as const) {
  test(`Controls.isApplePlatform() is ${expected} on ${platform}`, (t) => {
    mockPlatform(t, platform);

    assert.equal(isApplePlatform(), expected);
  });
}
