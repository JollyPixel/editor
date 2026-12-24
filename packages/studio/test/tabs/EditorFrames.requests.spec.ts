// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { EditorFrames } from "../../src/tabs/EditorFrames.ts";
import {
  disposeFrames,
  editorFrames,
  frame,
  launchFrame,
  recordPosts
} from "../helpers/editorFrames.ts";
import { MAP_TAB } from "../helpers/editorTabs.ts";

let ports: MessagePort[] = [];

afterEach(() => {
  for (const port of ports) {
    port.close();
  }
  disposeFrames();
});

function framesWithMap(): { frames: EditorFrames; posted: unknown[]; } {
  const frames = editorFrames();
  frames.show(MAP_TAB);
  ports = [];

  return {
    frames,
    posted: recordPosts(frame().contentWindow, ports)
  };
}

for (const [noun, type, ask, answer] of [
  [
    "capture",
    "jolly-profile-capture",
    (frames: EditorFrames, amount: number) => frames.captureProfile("map-1", {
      frames: amount,
      timeoutMs: 1_000
    }),
    { frames: 30 }
  ],
  [
    "snapshot",
    "jolly-snapshot",
    (frames: EditorFrames, amount: number) => frames.snapshot("map-1", {
      size: amount,
      timeoutMs: 1_000
    }),
    { size: 30 }
  ]
] as const) {
  describe(`EditorFrames ${noun}`, () => {
    test("asks a launched frame and settles on the answer of its port", async() => {
      const { frames, posted } = framesWithMap();
      launchFrame();
      posted.length = 0;
      ports.length = 0;

      const taken = ask(frames, 30);
      const failed = ask(frames, 30);
      ports[0].postMessage({ error: null, result: new Uint8Array([1, 2]) });
      ports[1].postMessage({ error: "Off screen", result: null });

      const request = { type, ...answer, timeoutMs: 1_000 };
      assert.deepEqual(posted, [request, request]);
      assert.deepEqual(await taken, new Uint8Array([1, 2]));
      await assert.rejects(failed, /Off screen/);
    });

    test("fails while the editor loads, once it reloads or closes, and without one", async() => {
      const { frames } = framesWithMap();

      const loading = ask(frames, 30);
      launchFrame();
      const reloaded = ask(frames, 30);
      launchFrame();
      const removed = ask(frames, 30);
      frames.remove("map-1");

      await assert.rejects(loading, /still loading/);
      await assert.rejects(reloaded, new RegExp(`closed before its ${noun} ended`));
      await assert.rejects(removed, new RegExp(`closed before its ${noun} ended`));
      await assert.rejects(ask(frames, 30), /no editor running/);
    });
  });
}

describe("EditorFrames.shows", () => {
  test("is true only once the editor launched and while its tab is on screen", () => {
    const { frames } = framesWithMap();

    assert.equal(frames.shows("map-1"), false);
    launchFrame();
    assert.equal(frames.shows("map-1"), true);
    frames.show(null);
    assert.equal(frames.shows("map-1"), false);
    frames.show(MAP_TAB);
    frames.remove("map-1");
    assert.equal(frames.shows("map-1"), false);
  });
});
