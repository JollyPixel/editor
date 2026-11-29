// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { remotePartition } from "../../../src/main/sessions/partitions.ts";

// CONSTANTS
const kOrigin = "https://studio.example.com";

describe("remotePartition", () => {
  it("names a persistent session per origin", () => {
    const team = remotePartition(kOrigin);

    assert.match(team, /^persist:/);
    assert.equal(remotePartition(kOrigin), team);
    assert.notEqual(remotePartition("https://studio.example.com:8443"), team);
  });
});
