// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { HighlightSilhouette } from "@jolly-pixel/three";
import { PeerMarks } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { HighlightBridge } from "#src/features/selection/HighlightBridge.ts";
import type { ModelBlock } from "#src/scene/blocks/index.ts";
import { PresenceStore } from "#src/state/index.ts";
import { createModelFixture } from "../../fixtures/model.ts";

function stubRenderer(): THREE.WebGPURenderer {
  return { render: () => void 0 } as unknown as THREE.WebGPURenderer;
}

function findPivotMarker(
  block: ModelBlock
): THREE.Sprite | undefined {
  return block.node.children.find(
    (child): child is THREE.Sprite => child.name === "pivot_visual"
  );
}

function findOverlay(
  block: ModelBlock
): HighlightSilhouette | undefined {
  return block.mesh.children.find(
    (child): child is HighlightSilhouette => child instanceof HighlightSilhouette
  );
}

function createHarness() {
  const { scene, blocks, selection, addBlock } = createModelFixture();
  const presence = new PresenceStore();
  const highlight = new HighlightBridge({
    renderer: stubRenderer(),
    scene,
    camera: new THREE.PerspectiveCamera(),
    blocks,
    selection,
    presence
  });

  return { selection, addBlock, presence, highlight };
}

function peerMarks(
  uuid: string,
  clientId = "bob",
  color = "#ff0000"
): PeerMarks<string> {
  return new PeerMarks([
    [{ clientId, displayName: "Bob", color }, uuid]
  ]);
}

describe("HighlightBridge local selection", () => {
  test("shows the selection ghost and a box outline on the selected block", () => {
    const { selection, addBlock } = createHarness();
    const block = addBlock();

    selection.select(block.uuid);

    assert.ok(block.mesh.children.some((child) => child.name === "selection-texture-ghost"));
    assert.ok(findOverlay(block));
  });

  test("hides the ghost again once a different block is selected", () => {
    const { selection, addBlock } = createHarness();
    const first = addBlock();
    const second = addBlock();

    selection.select(first.uuid);
    selection.select(second.uuid);

    assert.ok(!first.mesh.children.some((child) => child.name === "selection-texture-ghost"));
  });
});

describe("HighlightBridge local hover", () => {
  test("shows a box outline on the hovered block", () => {
    const { selection, addBlock } = createHarness();
    const block = addBlock();

    selection.hover(block.uuid);

    assert.ok(findOverlay(block));
  });
});

describe("HighlightBridge peer selection", () => {
  test("shows a box outline for the peer's selected block without touching the local pivot marker", () => {
    const { addBlock, presence } = createHarness();
    const block = addBlock();

    presence.blockSelections = peerMarks(block.uuid);

    assert.ok(findOverlay(block));
    assert.equal(findPivotMarker(block)?.visible, false);
  });

  test("clears the outline once the peer's mark drops out", () => {
    const { addBlock, presence } = createHarness();
    const block = addBlock();
    presence.blockSelections = peerMarks(block.uuid);

    presence.blockSelections = new PeerMarks();

    assert.equal(findOverlay(block)?.uuid, undefined);
  });

  test("moves the outline when the peer selects a different block", () => {
    const { addBlock, presence } = createHarness();
    const first = addBlock();
    const second = addBlock();
    presence.blockSelections = peerMarks(first.uuid);

    presence.blockSelections = peerMarks(second.uuid);

    assert.equal(findOverlay(first)?.uuid, undefined);
    assert.ok(findOverlay(second));
  });
});

describe("HighlightBridge peer hover", () => {
  test("shows a box outline for the peer's hovered block", () => {
    const { addBlock, presence } = createHarness();
    const block = addBlock();

    presence.blockHovers = peerMarks(block.uuid);

    assert.ok(findOverlay(block));
  });

  test("clears the outline once the peer stops hovering", () => {
    const { addBlock, presence } = createHarness();
    const block = addBlock();
    presence.blockHovers = peerMarks(block.uuid);

    presence.blockHovers = new PeerMarks();

    assert.equal(findOverlay(block)?.uuid, undefined);
  });
});

describe("HighlightBridge block lifecycle", () => {
  test("registers blocks that already existed before construction", () => {
    const { scene, blocks, selection, addBlock } = createModelFixture();
    const block = addBlock();
    const presence = new PresenceStore();

    new HighlightBridge({
      renderer: stubRenderer(),
      scene,
      camera: new THREE.PerspectiveCamera(),
      blocks,
      selection,
      presence
    });
    selection.select(block.uuid);

    assert.ok(findOverlay(block));
  });

  test("registers blocks added after construction", () => {
    const { selection, addBlock } = createHarness();

    const block = addBlock();
    selection.select(block.uuid);

    assert.ok(findOverlay(block));
  });
});

describe("HighlightBridge shown", () => {
  test("hides the local selection, its ghost and the local hover while hidden", () => {
    const { selection, addBlock, highlight } = createHarness();
    const selected = addBlock();
    const hovered = addBlock();
    selection.select(selected.uuid);
    selection.hover(hovered.uuid);

    highlight.shown = false;

    assert.equal(findOverlay(selected)?.uuid, undefined);
    assert.equal(findOverlay(hovered)?.uuid, undefined);
    assert.ok(!selected.mesh.children.some((child) => child.name === "selection-texture-ghost"));
  });

  test("hides peer marks, including those that arrive while hidden", () => {
    const { addBlock, presence, highlight } = createHarness();
    const first = addBlock();
    const second = addBlock();
    presence.blockSelections = peerMarks(first.uuid);

    highlight.shown = false;
    presence.blockHovers = peerMarks(second.uuid);

    assert.equal(findOverlay(first)?.uuid, undefined);
    assert.equal(findOverlay(second)?.uuid, undefined);
  });

  test("brings back the current selection and peer marks once shown again", () => {
    const { selection, addBlock, presence, highlight } = createHarness();
    const selected = addBlock();
    const peerSelected = addBlock();
    highlight.shown = false;
    selection.select(selected.uuid);
    presence.blockSelections = peerMarks(peerSelected.uuid);

    highlight.shown = true;

    assert.ok(findOverlay(selected));
    assert.ok(selected.mesh.children.some((child) => child.name === "selection-texture-ghost"));
    assert.ok(findOverlay(peerSelected));
  });
});

describe("HighlightBridge dispose", () => {
  test("stops forwarding further block and presence changes", () => {
    const { selection, addBlock, presence, highlight } = createHarness();
    const block = addBlock();

    highlight.dispose();

    assert.doesNotThrow(() => selection.select(block.uuid));
    assert.doesNotThrow(() => selection.hover(block.uuid));
    assert.doesNotThrow(() => {
      presence.blockSelections = peerMarks(block.uuid);
    });
    assert.doesNotThrow(() => {
      presence.blockHovers = peerMarks(block.uuid);
    });
  });
});
