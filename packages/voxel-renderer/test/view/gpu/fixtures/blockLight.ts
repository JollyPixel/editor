// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  emissive,
  mrt
} from "three/tsl";

// Import Internal Dependencies
import type { BlockLightFalloff } from "../../../../src/index.ts";
import { makeBlockDef } from "../../../helpers/blocks.ts";
import { createView, placeCube } from "../../../helpers/view.ts";
import {
  drawTiles,
  ProbeStage,
  topCamera
} from "./ProbeStage.ts";

// CONSTANTS
const kTileTexels = 16;
const kCellPixels = 32;
const kFloorLength = 12;
const kFloorId = 1;
const kGlowId = 2;
const kOccluder = { x: 3, y: 2, z: 0 };

export interface BlockLightProbeOptions {
  forceWebGL: boolean;
  material?: "lambert" | "standard";
  strength?: number;
  output?: "color" | "emissive";
  falloff?: BlockLightFalloff;
  floorMetalness?: number;
  shadowFill?: number;
}

export interface BlockLightProbe {
  emitter: number[];
  floor: number[];
}

function sunOver(
  target: THREE.Vector3Like
): THREE.DirectionalLight {
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.position.set(target.x + 10, target.y + 10, target.z + 0.5);
  sun.target.position.set(target.x, target.y, target.z + 0.5);
  sun.target.updateMatrixWorld();
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -12,
    right: 12,
    top: 12,
    bottom: -12,
    near: 0.5,
    far: 60
  });
  sun.shadow.mapSize.set(1024, 1024);

  return sun;
}

export async function renderProbe(
  options: BlockLightProbeOptions
): Promise<BlockLightProbe> {
  const { forceWebGL, material = "lambert", strength = 1, floorMetalness, shadowFill } = options;
  const width = kFloorLength * kCellPixels;
  const stage = await ProbeStage.open({ forceWebGL, width, height: kCellPixels });
  if (options.output === "emissive") {
    stage.target.texture.name = "output";
    stage.renderer.setMRT(mrt({ output: emissive }));
  }
  const sunlit = shadowFill !== undefined;
  const view = createView({
    chunkSize: 8,
    layers: ["ground"],
    blocks: [
      makeBlockDef(kFloorId, "cube", {
        materialGroup: floorMetalness === undefined ? undefined : "floor"
      }),
      makeBlockDef(kGlowId, "cube", {
        defaultTexture: { col: 1, row: 0 },
        materialGroup: "glow"
      })
    ],
    materialGroups: [
      { id: "glow", emissive: "#ffffff", lightLevel: 15 },
      { id: "floor", metalness: floorMetalness ?? 0, roughness: 0.85 }
    ],
    rendering: { material },
    lighting: {
      blockLight: strength,
      blockLightFalloff: options.falloff,
      shadowFill,
      castShadow: sunlit,
      receiveShadow: sunlit
    }
  });
  view.loadBlockset(
    { id: "atlas", src: "", tileSize: kTileTexels },
    await drawTiles(kTileTexels, ["#ffffff", "#ff0000"])
  );
  for (let x = 0; x < kFloorLength; x++) {
    placeCube(view, "ground", { x, y: 0, z: 0 }, kFloorId);
  }
  placeCube(view, "ground", { x: 0, y: 1, z: 0 }, kGlowId);
  stage.scene.add(view.root);
  if (sunlit) {
    placeCube(view, "ground", kOccluder, kFloorId);
    stage.renderer.shadowMap.enabled = true;
    stage.scene.add(sunOver(kOccluder));
  }
  view.flush();

  try {
    const pixels = await stage.renderPixels(topCamera(kFloorLength, 1));
    const centers = Array.from({ length: kFloorLength }, (_, cell) => {
      const offset = ((width + (2 * cell) + 1) * kCellPixels / 2) * 4;

      return pixels.slice(offset, offset + 3);
    });

    return {
      emitter: centers[0],
      floor: centers.map(([red]) => red)
    };
  }
  finally {
    view.dispose();
    stage.dispose();
  }
}
