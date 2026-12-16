// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Client } from "@jolly-pixel/network/client";
import type { CaptureJSON } from "@jolly-pixel/profiler";
import type { StudioRequestBody } from "@jolly-pixel/server";
import { StudioRequestResponder } from "@jolly-pixel/server/client";
import {
  publishStudioTargets,
  signedInSocket,
  type Browser,
  type ServedBackend
} from "@jolly-pixel/server/testing";

// Import Internal Dependencies
import { McpAgent } from "../helpers/McpAgent.ts";
import {
  STUDIO_SUITE_TIMEOUT_MS,
  createAgentToken,
  registered,
  serveStudio
} from "../helpers/studio.ts";

type CaptureBody = Extract<StudioRequestBody, { action: "capture"; }>;

interface CaptureAnswer {
  captureId: string;
  rendering: {
    callsPerFrame: number;
    unattributedPerFrame: number;
  };
  frameCount: number;
  frames: { mean: number; };
  metrics: { id: string; label: string; mean: number; }[];
  slowestSpans: { name: string; duration: number; }[];
}

interface ComparisonAnswer {
  frames: { meanChange: number; withinNoise: boolean; };
  changed: { id: string; }[];
  withinNoise: string[];
}

function capture(
  frameMs: number,
  frames: number
): CaptureJSON {
  return {
    version: 1,
    startedAt: new Date(0).toISOString(),
    metrics: [{ id: "calls", label: "Draw calls", unit: "count", group: "Draw", better: "lower" }],
    samples: Array.from({ length: 8 }, (_, index) => {
      return { time: index * 250, values: { calls: 12 } };
    }),
    frames: Array.from({ length: frames }, (_, index) => {
      return { start: index * 20, duration: frameMs + ((index % 3) / 10) };
    }),
    spans: [
      {
        name: "Scene (Main)",
        track: "Passes",
        start: 1,
        duration: frameMs / 3,
        args: {
          kind: "render",
          frame: 1,
          frameDrawCalls: 12,
          drawCalls: 10,
          unattributedDrawCalls: 2
        }
      },
      { name: "Shadow", track: "Passes", start: 2, duration: 0.5, args: { kind: "render" } }
    ]
  };
}

async function servingStudio(
  backend: ServedBackend,
  owner: Browser,
  answer: (body: StudioRequestBody) => Promise<unknown>
): Promise<Disposable> {
  const client = new Client({
    reconnect: false,
    socket: () => signedInSocket(backend.socketUrl, owner)
  });
  const studio = StudioRequestResponder.join(client, answer);
  await publishStudioTargets(studio, { assetIds: ["map-1"], play: false });

  return {
    [Symbol.dispose]() {
      studio.dispose();
      client.destroy();
    }
  };
}

describe("GolemMcpServer profile tools", { timeout: STUDIO_SUITE_TIMEOUT_MS }, () => {
  test("captures an asset's editor in the owner's studio and compares two captures", async() => {
    await using backend = await serveStudio();
    const alice = await registered(backend, "Alice");
    const builder = await createAgentToken(backend, alice, "Builder");
    const asked: CaptureBody[] = [];
    using _studio = await servingStudio(backend, alice, async(body) => {
      assert.equal(body.action, "capture");
      asked.push(body);

      return capture(asked.length === 1 ? 12 : 6, body.frames);
    });
    await using agent = await McpAgent.connect({
      url: backend.url,
      token: builder.value
    });

    const before = await agent.call<CaptureAnswer>("profile_capture", { assetId: "map-1", frames: 60 });
    const after = await agent.call<CaptureAnswer>("profile_capture", { assetId: "map-1", frames: 60 });
    const comparison = await agent.call<ComparisonAnswer>("profile_compare", {
      before: before.captureId,
      after: after.captureId
    });

    assert.deepEqual(asked.map((body) => [body.target, body.frames]), [
      [{ kind: "asset", assetId: "map-1" }, 60],
      [{ kind: "asset", assetId: "map-1" }, 60]
    ]);
    assert.equal(before.frameCount, 60);
    assert.equal(before.frames.mean, 12.1);
    assert.deepEqual(before.metrics.map((metric) => [metric.id, metric.label, metric.mean]), [
      ["calls", "Draw calls", 12]
    ]);
    assert.equal(before.rendering.callsPerFrame, 12);
    assert.equal(before.rendering.unattributedPerFrame, 2);
    assert.deepEqual(before.slowestSpans.map((span) => span.name), ["Scene (Main)", "Shadow"]);
    assert.equal(comparison.frames.withinNoise, false);
    assert.ok(comparison.frames.meanChange < -5);
    assert.deepEqual(comparison.withinNoise, ["calls"]);
    assert.match(
      await agent.error("profile_compare", { before: "capture-9", after: after.captureId }),
      /No capture capture-9/
    );
  });

  test("answers the studio's reason when it cannot capture", async() => {
    await using backend = await serveStudio();
    const alice = await registered(backend, "Alice");
    const builder = await createAgentToken(backend, alice, "Builder");
    using _studio = await servingStudio(
      backend,
      alice,
      () => Promise.reject(new Error("This editor is not on screen."))
    );
    await using agent = await McpAgent.connect({
      url: backend.url,
      token: builder.value
    });

    assert.match(await agent.error("profile_capture", { assetId: "map-1" }), /not on screen/);
    assert.match(await agent.error("profile_capture", {}), /Play with profiler/);
  });
});
