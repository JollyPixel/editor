// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type { BlendGroupJSON } from "../../../../src/document/materials/BlendGroup.ts";
import { makeBlockDef } from "../../../helpers/blocks.ts";
import { createView, placeCube } from "../../../helpers/view.ts";
import {
  drawTiles,
  ProbeStage,
  pulledChunks,
  topCamera
} from "./ProbeStage.ts";

// CONSTANTS
const kTileTexels = 16;
const kCellPixels = 32;
const kColumns = 4;
const kRows = 2;

export interface BlendProbeOptions {
  forceWebGL: boolean;
  groups: [grass: string, dirt: string];
  blendGroups: BlendGroupJSON[];
}

export interface BlendProbe {
  width: number;
  pixels: number[];
}

export async function renderProbe(
  { forceWebGL, groups, blendGroups }: BlendProbeOptions
): Promise<BlendProbe> {
  const width = kColumns * kCellPixels;
  const stage = await ProbeStage.open({ forceWebGL, width, height: kRows * kCellPixels });
  const view = createView({
    chunkSize: 8,
    layers: ["ground"],
    blocks: groups.map((blendGroup, col) => makeBlockDef(col + 1, "cube", {
      defaultTexture: { col, row: 0 },
      blendGroup
    })),
    blendGroups
  });
  view.loadBlockset(
    { id: "atlas", src: "", tileSize: kTileTexels },
    await drawTiles(kTileTexels, ["#ff0000", "#0000ff"])
  );
  for (let x = 0; x < kColumns; x++) {
    for (let z = 0; z < kRows; z++) {
      placeCube(view, "ground", { x, y: 0, z }, x < kColumns / 2 ? 1 : 2);
    }
  }
  view.flush();
  pulledChunks(view);
  stage.scene.add(view.root, new THREE.AmbientLight(0xffffff, 1));

  try {
    return {
      width,
      pixels: await stage.renderPixels(topCamera(kColumns, kRows))
    };
  }
  finally {
    view.dispose();
    stage.dispose();
  }
}
