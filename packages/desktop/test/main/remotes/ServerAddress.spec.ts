// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { ServerAddressError } from "../../../src/main/remotes/errors/ServerAddressError.ts";
import { ServerAddress } from "../../../src/main/remotes/ServerAddress.ts";

describe("ServerAddress", () => {
  it("accepts https anywhere and http on this machine, ending the path with a slash", () => {
    const cases = [
      ["  https://studio.example.com  ", "https://studio.example.com/"],
      ["https://studio.example.com/team", "https://studio.example.com/team/"],
      ["http://localhost:5173", "http://localhost:5173/"],
      ["http://127.0.0.2:4100/", "http://127.0.0.2:4100/"],
      ["http://[::1]:4100/", "http://[::1]:4100/"]
    ];

    for (const [text, href] of cases) {
      assert.equal(ServerAddress.parse(text).href, href, text);
    }
  });

  it("refuses what a studio window must not load", () => {
    const refused = [
      "studio.example.com",
      "http://studio.example.com/",
      "http://192.168.1.20:4100/",
      "http://localhost.example.com/",
      "ftp://studio.example.com/",
      "file:///C:/studio/index.html",
      "https://alice:secret@studio.example.com/",
      "https://studio.example.com/?project=castle",
      "https://studio.example.com/#castle"
    ];

    for (const text of refused) {
      assert.throws(() => ServerAddress.parse(text), ServerAddressError, text);
    }
  });
});
