// Import Node.js Dependencies
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

// Import Third-party Dependencies
import { PeerFollow } from "@jolly-pixel/ui/network";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { BlockGrid } from "../../../../src/features/blocks/library/BlockGrid.ts";
import { BlockLibraryMirror } from "../../../../src/features/blocks/library/BlockLibraryMirror.ts";

// CONSTANTS
const kBlocks = Array.from({ length: 40 }, (_, id) => {
  return { id };
});

afterEach(() => {
  PeerFollow.page.personId = null;
});

test("shares the first block and fractional row, coalescing scrolls until disposal", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const room = new FakeRoom();
  const element = document.createElement("div");
  const mirror = new BlockLibraryMirror({ room, key: "library" }, element);
  mirror.layout(new BlockGrid(4, 60), kBlocks);
  for (const top of [70, 90]) {
    element.scrollTop = top;
    element.dispatchEvent(new window.Event("scroll"));
  }
  t.mock.timers.tick(50);
  assert.deepEqual(room.presencePatches.map((patch) => patch.library), [
    null,
    { id: 0, offset: 0 },
    { id: 4, offset: 0.5 }
  ]);
  element.scrollTop = 120;
  element.dispatchEvent(new window.Event("scroll"));
  mirror.dispose();
  t.mock.timers.tick(50);
  assert.equal(room.presencePatches.length, 3);
});

test("follows a late anchor across reflow, ignores malformed updates and restores local scroll", () => {
  const room = new FakeRoom();
  const element = document.createElement("div");
  const mirror = new BlockLibraryMirror({ room, key: "library" }, element);
  element.scrollTop = 30;
  mirror.layout(new BlockGrid(4, 60), kBlocks.slice(0, 8));
  room.addPeer("client", {
    profile: { username: "Ada", peerId: "ada" },
    presence: { library: { id: 12, offset: 0.25 } }
  });
  PeerFollow.page.personId = "ada";
  assert.equal(element.scrollTop, 30);
  mirror.layout(new BlockGrid(4, 60), kBlocks);
  assert.equal(element.scrollTop, 195);
  mirror.layout(new BlockGrid(3, 80), kBlocks);
  assert.equal(element.scrollTop, 340);
  room.patchPeerPresence("client", { library: { id: 0, offset: -1 } });
  assert.equal(element.scrollTop, 340);
  PeerFollow.page.personId = null;
  assert.equal(element.scrollTop, 40);
  mirror.dispose();
});
