// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  disposeFrames,
  editorFrames,
  frame,
  postFrom
} from "../helpers/editorFrames.ts";
import { MAP_TAB } from "../helpers/editorTabs.ts";

// CONSTANTS
const kRequest = { size: 512, timeoutMs: 1_000 };

let replyPorts: MessagePort[] = [];

afterEach(() => {
  for (const port of replyPorts) {
    port.close();
  }
  replyPorts = [];
  disposeFrames();
});

function recordSnapshotRequests(
  target: HTMLIFrameElement
): unknown[] {
  const requests: unknown[] = [];
  assert.ok(target.contentWindow);
  Object.assign(target.contentWindow, {
    postMessage: (message: { type?: string; }, _origin: string, transfer: Transferable[] = []) => {
      if (message.type === "jolly-snapshot") {
        requests.push(message);
        replyPorts.push(...transfer.filter((item) => item instanceof MessagePort));
      }
    }
  });

  return requests;
}

describe("EditorFrames snapshots", () => {
  test("asks a launched frame for a snapshot and settles on the answer of its port", async() => {
    const frames = editorFrames();
    frames.show(MAP_TAB);
    const requests = recordSnapshotRequests(frame());
    postFrom(frame().contentWindow, { type: "jolly-ready" });

    const taken = frames.snapshot("map-1", kRequest);
    const failed = frames.snapshot("map-1", { ...kRequest, size: 256 });
    const [first, second] = replyPorts;
    first?.postMessage({ error: null, result: new Uint8Array([1, 2]) });
    second?.postMessage({ error: "Off screen", result: null });

    assert.deepEqual(requests, [
      { type: "jolly-snapshot", size: 512, timeoutMs: 1_000 },
      { type: "jolly-snapshot", size: 256, timeoutMs: 1_000 }
    ]);
    assert.deepEqual(await taken, new Uint8Array([1, 2]));
    await assert.rejects(failed, /Off screen/);
  });

  test("shows an editor only once it launched and while its tab is on screen", () => {
    const frames = editorFrames();
    frames.show(MAP_TAB);
    recordSnapshotRequests(frame());
    const loading = frames.shows("map-1");
    postFrom(frame().contentWindow, { type: "jolly-ready" });
    const launched = frames.shows("map-1");
    frames.show(null);

    assert.deepEqual([loading, launched, frames.shows("map-1")], [false, true, false]);
  });

  test("fails a snapshot when its editor closes, and refuses an asset without editor", async() => {
    const frames = editorFrames();
    frames.show(MAP_TAB);
    recordSnapshotRequests(frame());
    postFrom(frame().contentWindow, { type: "jolly-ready" });

    const removed = frames.snapshot("map-1", kRequest);
    frames.remove("map-1");

    await assert.rejects(removed, /closed before its snapshot ended/);
    assert.equal(frames.shows("map-1"), false);
    await assert.rejects(frames.snapshot("map-1", kRequest), /no editor running/);
  });
});
