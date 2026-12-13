// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Client } from "@jolly-pixel/network/client";
import type {
  StudioRequestBody,
  StudioSnapshot
} from "@jolly-pixel/server";
import { StudioRequestResponder } from "@jolly-pixel/server/client";
import {
  publishStudioTargets,
  signedInSocket,
  type Browser,
  type ServedBackend
} from "@jolly-pixel/server/testing";
import type { CallToolResult } from "@modelcontextprotocol/server";

// Import Internal Dependencies
import { McpAgent } from "../helpers/McpAgent.ts";
import {
  STUDIO_SUITE_TIMEOUT_MS,
  createAgentToken,
  registered,
  serveStudio
} from "../helpers/studio.ts";

// CONSTANTS
const kPng = Uint8Array.of(0x89, 0x50, 0x4E, 0x47);

async function servingStudio(
  backend: ServedBackend,
  owner: Browser,
  assetIds: string[],
  answer: (body: StudioRequestBody) => Promise<unknown>
): Promise<Disposable> {
  const client = new Client({
    reconnect: false,
    socket: () => signedInSocket(backend.socketUrl, owner)
  });
  const studio = StudioRequestResponder.join(client, answer);
  await publishStudioTargets(studio, { assetIds, play: false });

  return {
    [Symbol.dispose]() {
      studio.dispose();
      client.destroy();
    }
  };
}

describe("GolemMcpServer snapshot tool", { timeout: STUDIO_SUITE_TIMEOUT_MS }, () => {
  test("answers the image the owner's studio renders, even for an asset it has not open", async() => {
    await using backend = await serveStudio();
    const alice = await registered(backend, "Alice");
    const builder = await createAgentToken(backend, alice, "Builder");
    const asked: StudioRequestBody[] = [];
    using _studio = await servingStudio(backend, alice, [], async(body) => {
      asked.push(body);

      return {
        type: "image/png",
        data: Buffer.from(kPng).toString("base64"),
        width: 1024,
        height: 512,
        views: ["front", "top"]
      } satisfies StudioSnapshot;
    });
    await using agent = await McpAgent.connect({
      url: backend.url,
      token: builder.value
    });

    const result = await agent.client.callTool({
      name: "render_snapshot",
      arguments: { assetId: "model-1", views: ["front", "top"] }
    }) as CallToolResult;
    const described = await agent.call("render_snapshot", { assetId: "model-1", size: 256 });

    assert.deepEqual(asked, [
      {
        action: "snapshot",
        target: { kind: "asset", assetId: "model-1" },
        views: ["front", "top"],
        size: 1024
      },
      {
        action: "snapshot",
        target: { kind: "asset", assetId: "model-1" },
        size: 256
      }
    ]);
    assert.equal(result.isError, undefined);
    assert.deepEqual(result.content[0], {
      type: "image",
      data: Buffer.from(kPng).toString("base64"),
      mimeType: "image/png"
    });
    assert.deepEqual(described, { views: ["front", "top"], width: 1024, height: 512 });
  });

  test("answers the studio's reason when it cannot take the snapshot, or none is open", async() => {
    await using backend = await serveStudio();
    const alice = await registered(backend, "Alice");
    const bob = await registered(backend, "Bob");
    const builder = await createAgentToken(backend, alice, "Builder");
    const helper = await createAgentToken(backend, bob, "Helper");
    using _studio = await servingStudio(
      backend,
      alice,
      ["map-1"],
      () => Promise.reject(new Error("This editor is not on screen: show its tab in the studio."))
    );
    await using agent = await McpAgent.connect({
      url: backend.url,
      token: builder.value
    });
    await using stranger = await McpAgent.connect({
      url: backend.url,
      token: helper.value
    });

    assert.match(
      await agent.error("render_snapshot", { assetId: "map-1", views: ["editor"] }),
      /not on screen/
    );
    assert.match(
      await stranger.error("render_snapshot", { assetId: "map-1" }),
      /No studio of your owner is open/
    );
    assert.match(
      await agent.error("render_snapshot", { assetId: "map-1", size: 4_096 }),
      /size/
    );
  });
});
