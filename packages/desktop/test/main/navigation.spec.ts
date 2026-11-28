// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import {
  navigation,
  remotePartition
} from "../../src/main/navigation.ts";

// CONSTANTS
const kOrigin = "https://studio.example.com";

describe("navigation", () => {
  it("keeps the server's own pages and sends web and mail links to the system", () => {
    assert.equal(navigation(kOrigin, "https://studio.example.com/p/castle/"), "inside");
    assert.equal(navigation(kOrigin, "https://studio.example.com:8443/"), "external");
    assert.equal(navigation(kOrigin, "http://studio.example.com/"), "external");
    assert.equal(navigation(kOrigin, "https://docs.example.com/"), "external");
    assert.equal(navigation(kOrigin, "mailto:team@example.com"), "external");
  });

  it("refuses any other scheme", () => {
    for (const target of [
      "file:///C:/Windows/System32/calc.exe",
      // oxlint-disable-next-line no-script-url
      "javascript:alert(1)",
      "ms-settings:privacy",
      "not a url"
    ]) {
      assert.equal(navigation(kOrigin, target), "refused", target);
    }
  });
});

describe("remotePartition", () => {
  it("names a persistent session per origin", () => {
    const team = remotePartition(kOrigin);

    assert.match(team, /^persist:/);
    assert.equal(remotePartition(kOrigin), team);
    assert.notEqual(remotePartition("https://studio.example.com:8443"), team);
  });
});
