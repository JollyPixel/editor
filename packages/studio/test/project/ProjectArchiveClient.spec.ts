// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ProjectArchiveClient } from "../../src/project/ProjectArchiveClient.ts";

describe("ProjectArchiveClient", () => {
  test("asks for the assets picked, and names a game export the server stopped on a build error", async() => {
    const requested: string[] = [];
    const endpoint = {
      url: "http://studio.test/api/",
      fetch: async(input: RequestInfo | URL) => {
        requested.push(new URL(String(input)).search);

        return new Response(new ReadableStream({
          pull(controller) {
            controller.error(new TypeError("terminated"));
          }
        }));
      }
    };

    await assert.rejects(
      new ProjectArchiveClient(endpoint, endpoint).downloadGame("reachable"),
      {
        name: "DownloadStoppedError",
        message: "The export stopped before its end, most likely on an " +
          "asset that fails to build: Play the game to see which one."
      }
    );
    assert.deepEqual(requested, ["?assets=reachable"]);
  });
});
