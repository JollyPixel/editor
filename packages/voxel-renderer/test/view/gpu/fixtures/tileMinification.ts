// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { makeBlockDef } from "../../../helpers/blocks.ts";
import { createView, placeCube } from "../../../helpers/view.ts";
import {
  drawTexture,
  ProbeStage,
  topCamera
} from "./ProbeStage.ts";

// CONSTANTS
const kTileTexels = 16;
const kPoleTop = { start: 6, size: 4 };
const kBlocks = 24;
const kPixels = 8;
const kGroups = ["grass", "dirt"];

export interface MinificationProbeOptions {
  forceWebGL: boolean;
  variant: "near" | "far" | "blended";
}

export async function renderProbe(
  { forceWebGL, variant }: MinificationProbeOptions
): Promise<number[]> {
  const stage = await ProbeStage.open({ forceWebGL, width: kPixels, height: kPixels });
  const blended = variant === "blended";
  const view = createView({
    chunkSize: 32,
    layers: ["poles"],
    blocks: kGroups.map((group, index) => makeBlockDef(index + 1, "poleY", {
      blendGroup: blended ? group : undefined
    })),
    blendGroups: blended ? kGroups.map((id) => {
      return { id, width: 3 };
    }) : [],
    range: variant === "far" ? { farDistance: 1 } : {}
  });
  if (variant === "far") {
    view.focus = { x: 1000, y: 0, z: 0 };
  }
  view.loadBlockset(
    { id: "atlas", src: "", tileSize: kTileTexels },
    await drawTexture(kTileTexels, kTileTexels, (context) => {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, kTileTexels, kTileTexels);
      context.fillStyle = "#ff0000";
      context.fillRect(kPoleTop.start, kPoleTop.start, kPoleTop.size, kPoleTop.size);
    })
  );
  for (let x = 0; x < kBlocks; x++) {
    for (let z = 0; z < kBlocks; z++) {
      placeCube(view, "poles", { x, y: 0, z }, ((x + z) % 2) + 1);
    }
  }
  view.flush();
  stage.scene.add(view.root, new THREE.AmbientLight(0xffffff, Math.PI));

  try {
    const pixels = await stage.renderPixels(topCamera(kBlocks, kBlocks));

    return [0, 1, 2].map((channel) => Math.max(
      ...pixels.filter((_, index) => index % 4 === channel)
    ));
  }
  finally {
    view.dispose();
    stage.dispose();
  }
}
