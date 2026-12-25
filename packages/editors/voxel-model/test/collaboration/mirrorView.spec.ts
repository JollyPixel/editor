// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  afterEach,
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { PeerFollow } from "@jolly-pixel/editor.host";

// Import Internal Dependencies
import {
  mirrorView,
  type ModelViewState
} from "#src/collaboration/mirrorView.ts";
import { TransformTool } from "#src/features/transform/TransformTool.ts";
import {
  AnimationFocusStore,
  MaterialFocusStore,
  TabStore
} from "#src/state/index.ts";
import { createModelFixture } from "../fixtures/model.ts";
import { createRoom } from "../fixtures/room.ts";
import { buildTarget } from "../fixtures/transformTargets.ts";

// CONSTANTS
const kView: ModelViewState = {
  tab: "texture",
  mode: "pos",
  space: "local",
  selected: null,
  material: null,
  animationSet: null,
  animationClip: null
};

function mirrored() {
  const room = createRoom();
  const { document, blocks, selection, addBlock } = createModelFixture();
  const tab = new TabStore();
  const tool = new TransformTool(buildTarget());
  const materialFocus = new MaterialFocusStore();
  const animationFocus = new AnimationFocusStore();
  const mine = addBlock().uuid;
  selection.select(mine);
  materialFocus.edit("my-material");
  const release = mirrorView({
    room,
    tab,
    tool,
    selection,
    blocks,
    materialFocus,
    animationFocus
  });

  return {
    room,
    document,
    selection,
    tool,
    mine,
    release,
    addBlock,
    view(): ModelViewState {
      const { setId, clipId } = animationFocus.focus;

      return {
        tab: tab.active,
        mode: tool.mode,
        space: tool.space,
        selected: selection.selected,
        material: materialFocus.edited,
        animationSet: setId,
        animationClip: clipId
      };
    },
    follow(mirror: unknown): void {
      room.addPeer("client-7", {
        profile: { username: "Ada", peerId: "ada" },
        presence: { mirror }
      });
      PeerFollow.page.personId = "ada";
    }
  };
}

afterEach(() => {
  PeerFollow.page.personId = null;
});

describe("mirrorView", () => {
  test("shares the local view, and stops once released", () => {
    const { room, tool, selection, view, mine, release } = mirrored();

    tool.mode = "angle";
    release();
    const shared = { ...kView, mode: "angle", selected: mine, material: "my-material" };
    assert.deepEqual(room.presence.mirror, shared);
    assert.deepEqual(view(), shared);

    selection.select(null);
    assert.deepEqual(room.presence.mirror, shared);
  });

  test("takes the whole view of the followed person, then gives its own back unselected", () => {
    const { follow, view, addBlock } = mirrored();
    const theirs: ModelViewState = {
      tab: "animate",
      mode: "size",
      space: "world",
      selected: addBlock().uuid,
      material: "their-material",
      animationSet: "set-1",
      animationClip: "walk"
    };

    follow(theirs);
    assert.deepEqual(view(), theirs);

    PeerFollow.page.personId = null;
    assert.deepEqual(view(), { ...kView, material: "my-material" });
  });

  test("selects the followed person's block only once the model holds it", () => {
    const { document, selection, follow, addBlock } = mirrored();
    const late = addBlock();
    const node = document.tree.nodes.block(late.uuid);
    assert.ok(node);
    document.remove(late.uuid);

    follow({ ...kView, selected: late.uuid });
    assert.equal(selection.selected, null);
    document.applyRemote({ action: "node-added", node });
    assert.equal(selection.selected, late.uuid);
  });

  test("ignores a view it cannot read, and reads fields of the wrong type as none", () => {
    for (const mirror of ["texture", null, { tab: "code" }, { mode: "spin" }, { space: "screen" }]) {
      const { follow, view, mine } = mirrored();
      follow(typeof mirror === "object" && mirror !== null ? { ...kView, ...mirror } : mirror);
      assert.equal(view().selected, mine, JSON.stringify(mirror));
      PeerFollow.page.personId = null;
    }

    const { follow, view } = mirrored();
    follow({ ...kView, selected: 1, material: 2, animationSet: 3, animationClip: 4 });
    assert.deepEqual(view(), kView);
  });
});
