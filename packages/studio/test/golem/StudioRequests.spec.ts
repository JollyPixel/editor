// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { FakeNetwork } from "@jolly-pixel/network/testing";
import {
  STUDIO_REQUEST_ASKED,
  STUDIO_REQUEST_REPLY,
  STUDIO_REQUEST_TARGETS,
  studioCaptureTimeoutMs,
  type StudioRequestBody
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { PlayStats } from "../../src/play/PlayStats.ts";
import { StudioRequests } from "../../src/golem/StudioRequests.ts";

function playing(
  stats: PlayStats
): void {
  stats.apply({
    type: "jolly-play-stats",
    timeOrigin: performance.timeOrigin,
    metrics: null,
    snapshot: {},
    frames: [],
    spans: []
  });
}

function studioRoom() {
  const room = new FakeNetwork().connect("studio");

  async function ask(
    body: StudioRequestBody
  ): Promise<unknown> {
    room.emit("message", { type: STUDIO_REQUEST_ASKED, requestId: "1", body });
    await setImmediate();

    return room.sent.at(-1);
  }

  return { room, ask };
}

describe("StudioRequests", () => {
  test("publishes its open tabs, and Play while it streams with the profiler", () => {
    const { room } = studioRoom();
    const open = ["map-1"];
    const stats = new PlayStats();
    const requests = new StudioRequests(room, {
      tabs: { ids: () => [...open] },
      captureProfile: () => Promise.resolve(null),
      snapshot: () => Promise.reject(new Error("No snapshot"))
    }, {
      stats,
      capture: () => Promise.resolve(null)
    });

    open.push("scene-1");
    requests.publish();
    playing(stats);
    stats.reset();
    requests.dispose();
    playing(stats);

    assert.deepEqual(room.sent, [
      { type: STUDIO_REQUEST_TARGETS, assetIds: ["map-1"], play: false },
      { type: STUDIO_REQUEST_TARGETS, assetIds: ["map-1", "scene-1"], play: false },
      { type: STUDIO_REQUEST_TARGETS, assetIds: ["map-1", "scene-1"], play: true },
      { type: STUDIO_REQUEST_TARGETS, assetIds: ["map-1", "scene-1"], play: false }
    ]);
  });

  test("captures the asset or the game a request names, within the capture budget", async() => {
    const { room, ask } = studioRoom();
    const asked: unknown[] = [];
    using _requests = new StudioRequests(room, {
      tabs: { ids: () => [] },
      captureProfile: (assetId, request) => {
        asked.push({ assetId, ...request });

        return Promise.resolve({ assetId });
      },
      snapshot: () => Promise.reject(new Error("No snapshot"))
    }, null);

    const asset = await ask({
      action: "capture",
      target: { kind: "asset", assetId: "map-1" },
      frames: 30
    });
    const play = await ask({ action: "capture", target: { kind: "play" }, frames: 30 });

    assert.deepEqual(asked, [{ assetId: "map-1", frames: 30, timeoutMs: studioCaptureTimeoutMs(30) }]);
    assert.deepEqual(asset, {
      type: STUDIO_REQUEST_REPLY,
      requestId: "1",
      error: null,
      result: { assetId: "map-1" }
    });
    assert.deepEqual(play, {
      type: STUDIO_REQUEST_REPLY,
      requestId: "1",
      error: "This studio cannot play.",
      result: null
    });
  });

  test("takes the snapshot a request names", async() => {
    const { room, ask } = studioRoom();
    const asked: unknown[] = [];
    using _requests = new StudioRequests(room, {
      tabs: { ids: () => [] },
      captureProfile: () => Promise.resolve(null),
      snapshot: (assetId, views, size) => {
        asked.push({ assetId, views, size });

        return Promise.resolve({ type: "image/png", data: "AA==", width: 1, height: 1, views: ["iso"] });
      }
    }, null);

    const answer = await ask({
      action: "snapshot",
      target: { kind: "asset", assetId: "model-1" },
      views: ["iso", "top"],
      size: 512
    });

    assert.deepEqual(asked, [{ assetId: "model-1", views: ["iso", "top"], size: 512 }]);
    assert.deepEqual(answer, {
      type: STUDIO_REQUEST_REPLY,
      requestId: "1",
      error: null,
      result: { type: "image/png", data: "AA==", width: 1, height: 1, views: ["iso"] }
    });
  });
});
