// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  afterEach,
  describe,
  test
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
import {
  BlockSelection,
  SelectionStore,
  ToolStore,
  VoxelLayerRef
} from "../../src/state/index.ts";

class FakeBlocksets extends Emitter<MapBlocksetsEvents> {
  #active: string | null = "stone-set";

  get activeBlocksetId(): string | null {
    return this.#active;
  }

  set activeBlocksetId(
    blocksetId: string | null
  ) {
    this.#active = blocksetId;
    this.emit("activeChange", blocksetId);
  }
}

interface MirrorHarness {
  room: FakeRoom;
  tool: ToolStore;
  selection: SelectionStore;
  block: BlockSelection;
  blocksets: FakeBlocksets;
  release(): void;
}

function mirrored(): MirrorHarness {
  const room = new FakeRoom();
  const tool = new ToolStore();
  const selection = new SelectionStore();
  selection.reconcile([new VoxelLayerRef("Ground"), new VoxelLayerRef("Roof")]);
  const block = new BlockSelection();
  block.id = 1;
  const blocksets = new FakeBlocksets();
  const release = mirrorView({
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
    blocksets
  });

  return { room, tool, selection, block, blocksets, release };
}

function ada(
  room: FakeRoom,
  view: Partial<MapViewState>
): void {
  const shared: MapViewState = {
    tool: "select",
    selectMode: "corners",
    layer: new VoxelLayerRef("Roof").key,
    block: 2,
    blockset: "wood-set",
    ...view
  };
  if (room.peers.has("client-7")) {
    room.patchPeerPresence("client-7", { mirror: shared });
  }
  else {
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { mirror: shared }
    });
  }
}

afterEach(() => {
  PeerFollow.page.personId = null;
});

describe("mirrorView", () => {
  test("shares the local tool, layer, block and blockset", () => {
    const { room, tool, release } = mirrored();

    tool.current = "select";
    release();

    assert.deepEqual(room.presencePatches.at(-1)?.mirror, {
      tool: "select",
      selectMode: "box",
      layer: new VoxelLayerRef("Ground").key,
      block: 1,
      blockset: "stone-set"
    });
  });

  test("takes the followed person's tool, layer, block and blockset, skipping what is unknown here", () => {
    const { room, tool, selection, block, blocksets, release } = mirrored();
    ada(room, {});

    PeerFollow.page.personId = "ada";
    const adopted = [
      tool.current,
      tool.selectMode,
      selection.voxelLayer,
      block.id,
      blocksets.activeBlocksetId
    ];
    ada(room, {
      tool: "brush",
      layer: new VoxelLayerRef("Gone").key,
      block: 9
    });
    release();

    assert.deepEqual(adopted, ["select", "corners", "Roof", 2, "wood-set"]);
    assert.deepEqual(
      [tool.current, selection.voxelLayer, block.id],
      ["brush", "Roof", 2]
    );
  });

  test("gives back the local tool, layer, block and blockset once following stops", () => {
    const { room, tool, selection, block, blocksets, release } = mirrored();
    ada(room, {});
    PeerFollow.page.personId = "ada";

    PeerFollow.page.personId = null;
    release();

    assert.deepEqual(
      [tool.current, tool.selectMode, selection.voxelLayer, block.id, blocksets.activeBlocksetId],
      ["brush", "box", "Ground", 1, "stone-set"]
    );
  });
});
