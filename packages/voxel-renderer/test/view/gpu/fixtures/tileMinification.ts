// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { renderFrames } from "./renderFrames.ts";
import { createView } from "../../../helpers/view.ts";

// CONSTANTS
const kTileTexels = 16;
const kPoleTop = { start: 6, size: 4 };
const kBlocks = 24;
const kPixels = 8;
const kGroups = ["grass", "dirt"];
const kFarFocus = { x: 1000, y: 0, z: 0 };

export type MinificationVariant = "near" | "far" | "blended";

export interface MinificationProbeOptions {
  forceWebGL: boolean;
  variant: MinificationVariant;
}

export interface MinificationProbe {
  maxRed: number;
  maxGreen: number;
  maxBlue: number;
}

async function poleTopTile(): Promise<HTMLImageElement> {
  const canvas = document.createElement("canvas");
  canvas.width = kTileTexels;
  canvas.height = kTileTexels;
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("The fixture canvas has no 2D context.");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, kTileTexels, kTileTexels);
  context.fillStyle = "#ff0000";
  context.fillRect(kPoleTop.start, kPoleTop.start, kPoleTop.size, kPoleTop.size);
  const image = new Image();
  image.src = canvas.toDataURL();
  await image.decode();

  return image;
}

export async function renderDistantPoles(
  options: MinificationProbeOptions
): Promise<MinificationProbe> {
  const renderer = new THREE.WebGPURenderer({
    forceWebGL: options.forceWebGL,
    antialias: false
  });
  renderer.setSize(kPixels, kPixels);
  await renderer.init();
  renderer.toneMapping = THREE.NoToneMapping;
  const target = new THREE.RenderTarget(kPixels, kPixels);
  renderer.setRenderTarget(target);

  const blended = options.variant === "blended";
  const view = createView({
    chunkSize: 32,
    blocks: kGroups.map((group, index) => {
      return {
        id: index + 1,
        name: group,
        shapeId: "poleY",
        defaultTexture: { blocksetId: "atlas", col: 0, row: 0 },
        blendGroup: blended ? group : undefined
      };
    }),
    blendGroups: blended ? kGroups.map((id) => {
      return { id, width: 3 };
    }) : [],
    range: options.variant === "far" ? { farDistance: 1 } : {}
  });
  if (options.variant === "far") {
    view.focus = kFarFocus;
  }
  view.loadBlockset(
    { id: "atlas", src: "", tileSize: kTileTexels },
    new THREE.Texture(await poleTopTile())
  );
  view.atlases.requireLoadedAtlas("atlas").texture.needsUpdate = true;
  const layer = view.document.world.addLayer("poles");
  for (let x = 0; x < kBlocks; x++) {
    for (let z = 0; z < kBlocks; z++) {
      layer.writeVoxelAt({ x, y: 0, z }, {
        blockId: ((x + z) % 2) + 1,
        transform: 0
      });
    }
  }
  view.flush();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.add(view.root, new THREE.AmbientLight(0xffffff, Math.PI));
  const camera = new THREE.OrthographicCamera(0, kBlocks, kBlocks, 0, 0.1, 100);
  camera.position.set(0, 10, kBlocks);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, kBlocks);
  camera.updateMatrixWorld();

  try {
    await renderFrames(renderer, 2, () => renderer.render(scene, camera));
    const pixels = await renderer.readRenderTargetPixelsAsync(
      target,
      0,
      0,
      kPixels,
      kPixels
    ) as Uint8Array;
    const probe: MinificationProbe = {
      maxRed: 0,
      maxGreen: 0,
      maxBlue: 0
    };
    for (let offset = 0; offset < pixels.length; offset += 4) {
      probe.maxRed = Math.max(probe.maxRed, pixels[offset]);
      probe.maxGreen = Math.max(probe.maxGreen, pixels[offset + 1]);
      probe.maxBlue = Math.max(probe.maxBlue, pixels[offset + 2]);
    }

    return probe;
  }
  finally {
    view.dispose();
    target.dispose();
    renderer.dispose();
  }
}
