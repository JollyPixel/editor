// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  afterEach,
  describe,
  test,
  type TestContext
} from "node:test";

// Import Third-party Dependencies
import { PeerFollow } from "@jolly-pixel/editor.host";
import { FakeRoom } from "@jolly-pixel/network/testing";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  mirrorView,
  type MapViewState
} from "../../src/boot/mirrorView.ts";
import type { MapBlocksetsEvents } from "../../src/features/blocksets/MapBlocksets.ts";
import type { EditorMapEvents } from "../../src/map/EditorMap.ts";
import {
  BlockSelection,
  SelectionStore,
  ToolStore
} from "../../src/state/index.ts";
import { voxelRef } from "../helpers/mapLayers.ts";

class FakeBlocksets extends Emitter<MapBlocksetsEvents> {
  activeBlocksetId: string | null = "stone-set";
}

function mirrored(
  t: TestContext
) {
  const room = new FakeRoom();
  const tool = new ToolStore();
  const selection = new SelectionStore();
  selection.reconcile([voxelRef("Ground"), voxelRef("Roof")]);
  const block = new BlockSelection();
  block.id = 1;
  const blocksets = new FakeBlocksets();
  const map = new Emitter<EditorMapEvents>();
  t.after(mirrorView({
    room,
    tool,
    selection,
    block,
    blocks: () => {
      return {
        has: (id: number) => id <= 2,
        get: () => undefined,
        [Symbol.iterator]: () => [][Symbol.iterator]()
      };
    },
    map,
    blocksets
  }));

  return {
    room,
    tool,
    selection,
    map,
    shown: () => [
      tool.current,
      tool.selectMode,
      selection.voxelLayer,
      block.id,
      blocksets.activeBlocksetId
    ],
    share: (view: Partial<Record<keyof MapViewState, unknown>> = {}) => {
      const mirror = {
        tool: "select",
        selectMode: "corners",
        layer: voxelRef("Roof").key,
        block: 2,
        blockset: "wood-set",
        ...view
      };
      if (room.peers.has("client-7")) {
        room.patchPeerPresence("client-7", { mirror });
      }
      else {
        room.addPeer("client-7", {
          profile: { username: "Ada", peerId: "ada" },
          presence: { mirror }
        });
      }
    }
  };
}

afterEach(() => {
  PeerFollow.page.personId = null;
});

describe("mirrorView", () => {
  test("shares the local tool, layer, block and blockset", (t) => {
    const { room, tool } = mirrored(t);

    tool.current = "select";

    assert.deepEqual(room.presencePatches.at(-1)?.mirror, {
      tool: "select",
      selectMode: "box",
      layer: voxelRef("Ground").key,
      block: 1,
      blockset: "stone-set"
    });
  });

  test("takes the followed person's view, skips what is unknown here, then gives back the local one", (t) => {
    const { shown, share } = mirrored(t);
    const local = shown();
    share();

    PeerFollow.page.personId = "ada";
    assert.deepEqual(shown(), ["select", "corners", "Roof", 2, "wood-set"]);

    share({
      tool: "brush",
      layer: voxelRef("Gone").key,
      block: 9
    });
    assert.deepEqual(shown(), ["brush", "corners", "Roof", 2, "wood-set"]);

    PeerFollow.page.personId = null;
    assert.deepEqual(shown(), local);
  });

  test("ignores a malformed view and the malformed parts of one", (t) => {
    const { shown, share } = mirrored(t);
    const local = shown();
    PeerFollow.page.personId = "ada";

    share({ tool: "laser" });
    assert.deepEqual(shown(), local);
    share({ selectMode: "lasso" });
    assert.deepEqual(shown(), local);

    share({
      layer: 3,
      block: "2",
      blockset: null
    });
    assert.deepEqual(shown(), ["select", "corners", ...local.slice(2)]);
  });

  test("takes the followed person's layer once the map holds it", (t) => {
    const { selection, map, share } = mirrored(t);
    share({ layer: voxelRef("Attic").key });
    PeerFollow.page.personId = "ada";
    assert.equal(selection.voxelLayer, "Ground");

    selection.reconcile(["Ground", "Roof", "Attic"].map(voxelRef));
    map.emit("reset");

    assert.equal(selection.voxelLayer, "Attic");
  });
});
