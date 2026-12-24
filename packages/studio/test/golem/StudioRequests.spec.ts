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
  type StudioRequestBody,
  type StudioSnapshot
} from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  StudioRequests,
  type ProfiledPlay
} from "../../src/golem/StudioRequests.ts";
import { PlayStats } from "../../src/play/PlayStats.ts";

// CONSTANTS
const kSnapshot: StudioSnapshot = {
  type: "image/png",
  data: "AA==",
  width: 1,
  height: 1,
  views: ["iso"]
};

function setup(
  play: ProfiledPlay | null
) {
  const room = new FakeNetwork().connect("studio");
  const open = ["map-1"];
  const asked: unknown[] = [];
  const requests = new StudioRequests(room, {
    tabs: { ids: () => [...open] },
    captureProfile: async(...args) => {
      asked.push(args);

      return "profile";
    },
    snapshot: async(...args) => {
      asked.push(args);

      return kSnapshot;
    }
  }, play);

  return {
    room,
    open,
    asked,
    requests,
    async ask(
      body: StudioRequestBody
    ): Promise<unknown> {
      room.emit("message", { type: STUDIO_REQUEST_ASKED, requestId: "1", body });
      await setImmediate();

      return room.sent.at(-1);
    }
  };
}

describe("StudioRequests", () => {
  test("publishes its open tabs, and Play while it streams with the profiler", () => {
    const stats = new PlayStats();
    const { room, open, requests } = setup({
      stats,
      capture: async() => null
    });
    function playing(): void {
      stats.apply({
        type: "jolly-play-stats",
        timeOrigin: performance.timeOrigin,
        metrics: null,
        snapshot: {},
        frames: [],
        spans: []
      });
    }

    open.push("scene-1");
    requests.publish();
    playing();
    stats.reset();
    requests.dispose();
    playing();

    assert.deepEqual(room.sent, [
      { type: STUDIO_REQUEST_TARGETS, assetIds: ["map-1"], play: false },
      { type: STUDIO_REQUEST_TARGETS, assetIds: open, play: false },
      { type: STUDIO_REQUEST_TARGETS, assetIds: open, play: true },
      { type: STUDIO_REQUEST_TARGETS, assetIds: open, play: false }
    ]);
  });

  test("captures or snapshots what a request names, within the capture budget", async() => {
    const { asked, ask } = setup({
      stats: new PlayStats(),
      capture: async(request) => {
        asked.push(["play", request]);

        return "play profile";
      }
    });
    const reply = {
      type: STUDIO_REQUEST_REPLY,
      requestId: "1",
      error: null
    };
    const request = {
      frames: 30,
      timeoutMs: studioCaptureTimeoutMs(30)
    };

    assert.deepEqual(await ask({
      action: "capture",
      target: { kind: "asset", assetId: "map-1" },
      frames: 30
    }), { ...reply, result: "profile" });
    assert.deepEqual(await ask({
      action: "capture",
      target: { kind: "play" },
      frames: 30
    }), { ...reply, result: "play profile" });
    assert.deepEqual(await ask({
      action: "snapshot",
      target: { kind: "asset", assetId: "model-1" },
      views: ["iso", "top"],
      size: 512
    }), { ...reply, result: kSnapshot });
    assert.deepEqual(asked, [
      ["map-1", request],
      ["play", request],
      ["model-1", ["iso", "top"], 512]
    ]);
  });

  test("refuses to capture the game of a studio that cannot play", async() => {
    const { ask } = setup(null);

    assert.deepEqual(await ask({ action: "capture", target: { kind: "play" }, frames: 30 }), {
      type: STUDIO_REQUEST_REPLY,
      requestId: "1",
      error: "This studio cannot play.",
      result: null
    });
  });
});
