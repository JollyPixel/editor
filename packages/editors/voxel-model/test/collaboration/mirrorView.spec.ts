// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  afterEach,
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { PeerFollow } from "@jolly-pixel/editor.host";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  mirrorView,
  type ModelViewState
} from "../../src/collaboration/mirrorView.ts";
import { TRANSFORM_MODE_ORDER } from "../../src/features/transform/gizmo/gizmoTools.ts";
import { TransformTool } from "../../src/features/transform/TransformTool.ts";
import type {
  ModelBlock,
  ModelBlocksEvents
} from "../../src/scene/blocks/index.ts";
import {
  AnimationFocusStore,
  BlockSelectionStore,
  MaterialFocusStore,
  TabStore
} from "../../src/state/index.ts";
import {
  createRoomHarness,
  type RoomHarness
} from "./roomHarness.ts";

class FakeBlocks extends Emitter<ModelBlocksEvents> {
  missing = new Set(["gone"]);

  get(
    uuid: string
  ): ModelBlock | undefined {
    return this.missing.has(uuid) ? undefined : {} as ModelBlock;
  }

  add(
    uuid: string
  ): void {
    this.missing.delete(uuid);
    this.emit("blockAdded", {} as ModelBlock);
  }
}

interface MirrorHarness {
  harness: RoomHarness;
  blocks: FakeBlocks;
  tab: TabStore;
  tool: TransformTool;
  selection: BlockSelectionStore;
  materialFocus: MaterialFocusStore;
  animationFocus: AnimationFocusStore;
  release(): void;
}

function mirrored(): MirrorHarness {
  const harness = createRoomHarness();
  const tab = new TabStore();
  const tool = new TransformTool({
    modes: TRANSFORM_MODE_ORDER,
    snapField: "snap",
    writable: true,
    locks: () => false,
    end: () => undefined,
    commit: () => undefined
  });
  const selection = new BlockSelectionStore();
  selection.select("mine");
  const materialFocus = new MaterialFocusStore();
  const animationFocus = new AnimationFocusStore();
  const blocks = new FakeBlocks();
  const release = mirrorView({
    room: harness.room,
    tab,
    tool,
    selection,
    blocks,
    materialFocus,
    animationFocus
  });

  return { harness, blocks, tab, tool, selection, materialFocus, animationFocus, release };
}

function ada(
  harness: RoomHarness,
  view: ModelViewState
): void {
  harness.addPeer("client-7", {
    profile: { username: "Ada", peerId: "ada" },
    presence: { mirror: view }
  });
  harness.emit("peer-joined", { clientId: "client-7" });
}

afterEach(() => {
  PeerFollow.page.personId = null;
});

describe("mirrorView", () => {
  test("shares the local tab, transform mode and selected block", () => {
    const { harness, tool, release } = mirrored();

    tool.mode = "angle";
    release();

    assert.deepEqual(harness.published.at(-1)?.mirror, {
      tab: "texture",
      mode: "angle",
      space: "local",
      selected: "mine",
      material: null,
      animationSet: null,
      animationClip: null
    });
  });

  test("takes the followed person's tab, mode and block, then gives its own back unselected", () => {
    const { harness, tab, tool, selection, release } = mirrored();
    ada(harness, {
      tab: "animate",
      mode: "size",
      space: "world",
      selected: "theirs",
      material: null,
      animationSet: null,
      animationClip: null
    });

    PeerFollow.page.personId = "ada";
    const adopted = [tab.active, tool.mode, tool.space, selection.selected];
    PeerFollow.page.personId = null;
    release();

    assert.deepEqual(adopted, ["animate", "size", "world", "theirs"]);
    assert.deepEqual(
      [tab.active, tool.mode, tool.space, selection.selected],
      ["texture", "pos", "local", null]
    );
  });

  test("takes the material they edit and the clip they animate, then gives its own back", () => {
    const { harness, materialFocus, animationFocus, release } = mirrored();
    materialFocus.edit("my-material");
    ada(harness, {
      tab: "animate",
      mode: "pos",
      space: "local",
      selected: null,
      material: "their-material",
      animationSet: "set-1",
      animationClip: "walk"
    });

    PeerFollow.page.personId = "ada";
    const adopted = [materialFocus.edited, animationFocus.focus];
    PeerFollow.page.personId = null;
    release();

    assert.deepEqual(adopted, ["their-material", { setId: "set-1", clipId: "walk" }]);
    assert.equal(materialFocus.edited, "my-material");
    assert.deepEqual(animationFocus.focus, { setId: null, clipId: null });
  });

  test("selects nothing when the followed person's block is not here", () => {
    const { harness, selection, release } = mirrored();
    ada(harness, {
      tab: "texture",
      mode: "pos",
      space: "local",
      selected: "gone",
      material: null,
      animationSet: null,
      animationClip: null
    });

    PeerFollow.page.personId = "ada";
    release();

    assert.equal(selection.selected, null);
  });

  test("selects the followed person's block once the model holds it", () => {
    const { harness, blocks, selection, release } = mirrored();
    ada(harness, {
      tab: "texture",
      mode: "pos",
      space: "local",
      selected: "gone",
      material: null,
      animationSet: null,
      animationClip: null
    });
    PeerFollow.page.personId = "ada";
    const skipped = selection.selected;

    blocks.add("gone");
    release();

    assert.deepEqual([skipped, selection.selected], [null, "gone"]);
  });
});
