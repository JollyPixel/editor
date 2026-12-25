// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FrameRate } from "@jolly-pixel/runtime";

// Import Internal Dependencies
import {
  HOST_PARAMS,
  offlineQuery,
  type HostParams
} from "#src/launch/HostParams.ts";
import { QueryParams } from "#src/launch/QueryParams.ts";

// CONSTANTS
const kAbsent: HostParams = {
  frameRate: undefined,
  samples: undefined,
  gpuTime: false,
  bootCapture: false,
  username: undefined,
  offline: undefined,
  render: undefined
};

describe("HOST_PARAMS", () => {
  test("reads each parameter, dropping absent ones and values the runtime cannot use", () => {
    const cases: [string, Partial<HostParams>][] = [
      ["", {}],
      ["?max-fps=10", { frameRate: FrameRate.capped(10) }],
      ["?max-fps=0", {}],
      ["?max-fps=-5", {}],
      ["?max-fps=Infinity", {}],
      ["?samples=0", { samples: 0 }],
      ["?samples=1.5", {}],
      ["?samples=-1", {}],
      ["?gpu-time&boot-capture", { gpuTime: true, bootCapture: true }],
      ["?username=%20Ada", { username: "Ada" }],
      ["?username=%20", {}],
      ["?offline=%20demo%20", { offline: { name: "demo" } }],
      ["?offline=%20", { offline: { name: undefined } }],
      [`?${new URLSearchParams(offlineQuery("studio"))}`, { offline: { name: "studio" } }],
      ["?render=continuous", { render: "continuous" }],
      ["?render=%20on-demand", { render: "on-demand" }],
      ["?render=always", {}]
    ];

    for (const [search, expected] of cases) {
      assert.deepEqual(HOST_PARAMS.read(search), { ...kAbsent, ...expected }, search);
    }
  });
});

test("QueryParams falls back when a number is missing or malformed", () => {
  const params = new QueryParams((query) => [
    query.number("samples", 4),
    query.number("max-fps", 60),
    query.number("max-fps")
  ]);

  assert.deepEqual(params.read("?samples=oops"), [4, 60, undefined]);
});
