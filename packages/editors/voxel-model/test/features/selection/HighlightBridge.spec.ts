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
import {
  PresenceStore,
  type BlockSelectionStore
} from "#src/state/index.ts";
import {
  pivotMarker,
  selectionGhost
} from "../../fixtures/blocks.ts";
import { createModelFixture } from "../../fixtures/model.ts";
import { BOB } from "../../fixtures/peers.ts";

type MarkBlock = (
  stores: { selection: BlockSelectionStore; presence: PresenceStore; },
  uuid: string | null
) => void;

// CONSTANTS
const kMarks: [string, MarkBlock][] = [
  ["selection", ({ selection }, uuid) => selection.select(uuid)],
  ["hover", ({ selection }, uuid) => selection.hover(uuid)],
  ["emphasis", ({ selection }, uuid) => selection.emphasize(uuid === null ? [] : [uuid])],
  ["peer selection", ({ presence }, uuid) => {
    presence.blockSelections = peerMarks(uuid);
  }],
  ["peer hover", ({ presence }, uuid) => {
    presence.blockHovers = peerMarks(uuid);
  }]
];

function peerMarks(
  uuid: string | null
): PeerMarks<string> {
  return new PeerMarks(uuid === null ? [] : [[BOB, uuid]]);
}

function outlined(
  blocks: ModelBlock[]
): boolean[] {
  return blocks.map(({ mesh }) => mesh.children.some((child) => child instanceof HighlightSilhouette));
}

function createHarness() {
  const { scene, blocks, selection, addBlock } = createModelFixture();
  const presence = new PresenceStore();

  return {
    selection,
    addBlock,
    presence,
    bridge: () => new HighlightBridge({
      renderer: { render: () => undefined } as unknown as THREE.WebGPURenderer,
      scene,
      camera: new THREE.PerspectiveCamera(),
      blocks,
      selection,
      presence
    })
  };
}

describe("HighlightBridge", () => {
  for (const [name, mark] of kMarks) {
    test(`outlines the block under a ${name}, except while hidden`, () => {
      const harness = createHarness();
      const { addBlock, bridge } = harness;
      const early = addBlock();
      mark(harness, early.uuid);
      const highlight = bridge();
      const pair = [early, addBlock()];

      assert.deepEqual(outlined(pair), [true, false], "marked before the bridge");
      mark(harness, pair[1].uuid);
      assert.deepEqual(outlined(pair), [false, true], "moved to a block added later");

      highlight.shown = false;
      assert.deepEqual(outlined(pair), [false, false], "hidden");
      mark(harness, early.uuid);
      assert.deepEqual(outlined(pair), [false, false], "marked while hidden");
      highlight.shown = true;
      assert.deepEqual(outlined(pair), [true, false], "shown again");

      mark(harness, null);
      assert.deepEqual(outlined(pair), [false, false], "cleared");
      assert.equal(pivotMarker(early).visible, false);

      highlight.dispose();
      mark(harness, early.uuid);
      assert.deepEqual(outlined(pair), [false, false], "disposed");
    });
  }

  test("shows the ghost of the selected block only", () => {
    const { selection, addBlock, bridge } = createHarness();
    const pair = [addBlock(), addBlock()];
    const highlight = bridge();
    function ghosts() {
      return pair.map((block) => selectionGhost(block) !== undefined);
    }

    selection.hover(pair[0].uuid);
    selection.select(pair[0].uuid);
    assert.deepEqual(ghosts(), [true, false]);
    selection.select(pair[1].uuid);
    assert.deepEqual(ghosts(), [false, true]);
    highlight.shown = false;
    assert.deepEqual(ghosts(), [false, false]);
    highlight.shown = true;
    assert.deepEqual(ghosts(), [false, true]);
  });
});
