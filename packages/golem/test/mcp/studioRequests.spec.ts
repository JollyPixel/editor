// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { CaptureJSON } from "@jolly-pixel/profiler";
import type { StudioRequestBody } from "@jolly-pixel/server";
import { StudioRequestResponder } from "@jolly-pixel/server/client";
import { publishStudioTargets } from "@jolly-pixel/server/testing";

// Import Internal Dependencies
import { GOLEM_KEPT_CAPTURES } from "#src/profiler/GolemProfiler.ts";
import {
  STUDIO_SUITE,
  ServedStudio
} from "../helpers/ServedStudio.ts";

// CONSTANTS
const kModel = { kind: "asset", assetId: "model-1" };

function capture(
  frameMs: number,
  frames: number
): CaptureJSON {
  const pass = { name: "Main", track: "Passes", start: 1, duration: frameMs / 3 };

  return {
    version: 1,
    startedAt: new Date(0).toISOString(),
    metrics: [
      { id: "calls", label: "Draw calls", unit: "count", group: "Draw", better: "lower" },
      { id: "gpu", label: "GPU", unit: "ms", group: "GPU", better: "lower" }
    ],
    samples: Array.from({ length: 8 }, (_, index) => {
      return { time: index * 250, values: { calls: 12 } };
    }),
    frames: Array.from({ length: frames }, (_, index) => {
      return { start: index * 20, duration: frameMs + ((index % 3) / 10) };
    }),
    spans: [
      { ...pass, args: { frame: 1, frameDrawCalls: 12, drawCalls: 10, unattributedDrawCalls: 2, gpu: 4 } },
      { ...pass, args: { frame: 2, frameDrawCalls: 8, drawCalls: 9, unattributedDrawCalls: -1 } },
      { ...pass, name: "Shadow", duration: 0.5, args: { frame: 2 } },
      { ...pass, name: "Task", track: "Main", duration: 0.1, args: { frame: 2 } }
    ]
  };
}

async function answering(
  studio: ServedStudio,
  assetIds: string[],
  answer: (body: StudioRequestBody) => Promise<unknown>
): Promise<Disposable> {
  const responder = StudioRequestResponder.join(await studio.client("Alice"), answer);
  await publishStudioTargets(responder, { assetIds, play: false });

  return { [Symbol.dispose]: () => responder.dispose() };
}

describe("studio request tools", STUDIO_SUITE, () => {
  test("answer the image the owner's studio renders, even for an asset it has not open", async() => {
    await using studio = await ServedStudio.open();
    const asked: StudioRequestBody[] = [];
    const data = Buffer.from([0x89, 0x50]).toString("base64");
    const views = ["front", "top"];
    using _studio = await answering(studio, [], async(body) => {
      asked.push(body);

      return { type: "image/png", data, width: 1024, height: 512, views };
    });
    const agent = await studio.mcp("Alice");

    const { content } = await agent.result("render_snapshot", { assetId: "model-1", views });
    await agent.call("render_snapshot", { assetId: "model-1", size: 256 });

    assert.deepEqual(asked, [
      { action: "snapshot", target: kModel, views, size: 1024 },
      { action: "snapshot", target: kModel, size: 256 }
    ]);
    assert.deepEqual(content, [
      { type: "image", data, mimeType: "image/png" },
      { type: "text", text: JSON.stringify({ views, width: 1024, height: 512 }) }
    ]);
  });

  test("summarize an editor's captures, and compare those still kept", async() => {
    await using studio = await ServedStudio.open();
    const asked: StudioRequestBody[] = [];
    using _studio = await answering(studio, ["model-1"], async(body) => {
      assert.ok(body.action === "capture");
      asked.push(body);

      return capture(asked.length === 1 ? 12 : 6, body.frames);
    });
    const agent = await studio.mcp("Alice");
    assert.match(
      await agent.error("profile_compare", { before: "capture-1", after: "capture-2" }),
      /No capture capture-1: the golem keeps none yet/
    );

    const before = await agent.call<any>("profile_capture", { assetId: "model-1", frames: 60 });
    await agent.call("profile_capture", { assetId: "model-1" });
    const comparison = await agent.call<any>("profile_compare", {
      before: "capture-1",
      after: "capture-2"
    });

    assert.deepEqual(asked, [60, 120].map((frames) => {
      return { action: "capture", target: kModel, frames };
    }));
    assert.partialDeepStrictEqual(before, {
      captureId: "capture-1",
      target: kModel,
      frameCount: 60,
      frames: { mean: 12.1 },
      rendering: { frames: 2, callsPerFrame: 10, unattributedPerFrame: 0.5, mismatches: 1 },
      slowestSpans: [{ name: "Main" }, { name: "Main" }, { name: "Shadow" }, { name: "Task" }]
    });
    assert.deepEqual(before.metrics.map(({ id, label, mean }: any) => [id, label, mean]), [
      ["calls", "Draw calls", 12]
    ]);
    assert.deepEqual(
      before.rendering.passes.map(
        ({ name, runs, gpuMsPerRun, drawsPerFrame }: any) => [name, runs, gpuMsPerRun, drawsPerFrame]
      ),
      [["Main", 2, 4, { drawCalls: 9.5 }], ["Shadow", 1, null, {}]]
    );
    assert.equal(comparison.frames.withinNoise, false);
    assert.ok(comparison.frames.meanChange < -5);
    assert.deepEqual([comparison.changed, comparison.withinNoise], [[], ["calls"]]);

    for (let kept = 2; kept <= GOLEM_KEPT_CAPTURES; kept++) {
      await agent.call("profile_capture", { assetId: "model-1", frames: 1 });
    }
    assert.match(
      await agent.error("profile_compare", { before: "capture-1", after: "capture-2" }),
      /keeps capture-2, .*, capture-9\./
    );
  });

  test("answer the studio's reason when it cannot, or none is open", async() => {
    await using studio = await ServedStudio.open();
    using _studio = await answering(
      studio,
      ["model-1"],
      () => Promise.reject(new Error("This editor is not on screen."))
    );
    const agent = await studio.mcp("Alice");
    const stranger = await studio.mcp("Bob");
    const { assetId } = kModel;

    for (const [caller, tool, args, reason] of [
      [agent, "render_snapshot", { assetId, views: ["editor"] }, /not on screen/],
      [agent, "render_snapshot", { assetId, size: 4_096 }, /size/],
      [stranger, "render_snapshot", { assetId }, /No studio of your owner is open/],
      [agent, "profile_capture", { assetId }, /not on screen/],
      [agent, "profile_capture", {}, /Play with profiler/]
    ] as const) {
      assert.match(await caller.error(tool, args), reason);
    }
  });
});
