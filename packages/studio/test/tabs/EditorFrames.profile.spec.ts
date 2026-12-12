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
const kRequest = { frames: 30, timeoutMs: 1_000 };

let replyPorts: MessagePort[] = [];

afterEach(() => {
  for (const port of replyPorts) {
    port.close();
  }
  replyPorts = [];
  disposeFrames();
});

function recordCaptureRequests(
  target: HTMLIFrameElement
): unknown[] {
  const requests: unknown[] = [];
  assert.ok(target.contentWindow);
  Object.assign(target.contentWindow, {
    postMessage: (message: { type?: string; }, _origin: string, transfer: Transferable[] = []) => {
      if (message.type === "jolly-profile-capture") {
        requests.push(message);
        replyPorts.push(...transfer.filter((item) => item instanceof MessagePort));
      }
    }
  });

  return requests;
}

function launch(): void {
  postFrom(frame().contentWindow, { type: "jolly-ready" });
}

describe("EditorFrames profile captures", () => {
  test("asks a launched frame for a capture and settles on the answer of its port", async() => {
    const frames = editorFrames();
    frames.show(MAP_TAB);
    const requests = recordCaptureRequests(frame());
    launch();

    const captured = frames.captureProfile("map-1", kRequest);
    const failed = frames.captureProfile("map-1", { ...kRequest, frames: 60 });
    const [first, second] = replyPorts;
    first?.postMessage({ error: null, capture: { version: 1 } });
    second?.postMessage({ error: "Off screen", capture: null });

    assert.deepEqual(requests, [
      { type: "jolly-profile-capture", frames: 30, timeoutMs: 1_000 },
      { type: "jolly-profile-capture", frames: 60, timeoutMs: 1_000 }
    ]);
    assert.deepEqual(await captured, { version: 1 });
    await assert.rejects(failed, /Off screen/);
  });

  test("refuses a frame still loading, and fails captures when its editor reloads or closes", async() => {
    const frames = editorFrames();
    frames.show(MAP_TAB);
    recordCaptureRequests(frame());

    const loading = frames.captureProfile("map-1", kRequest);
    launch();
    const reloaded = frames.captureProfile("map-1", kRequest);
    launch();
    const removed = frames.captureProfile("map-1", kRequest);
    frames.remove("map-1");

    await assert.rejects(loading, /still loading/);
    await assert.rejects(reloaded, /closed before its capture ended/);
    await assert.rejects(removed, /closed before its capture ended/);
    await assert.rejects(frames.captureProfile("map-1", kRequest), /no editor running/);
  });
});
