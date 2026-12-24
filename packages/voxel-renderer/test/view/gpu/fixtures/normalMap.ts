// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { makeBlockDef } from "../../../helpers/blocks.ts";
import { createView, placeCube } from "../../../helpers/view.ts";
import { drawTiles, ProbeStage } from "./ProbeStage.ts";

// CONSTANTS
const kTileTexels = 16;
const kCellPixels = 32;
const kTilt = 0.5;
const kDirections = {
  flat: [0, 0, 1],
  right: [kTilt, 0, 1],
  left: [-kTilt, 0, 1],
  up: [0, kTilt, 1],
  down: [0, -kTilt, 1]
} satisfies Record<string, THREE.Vector3Tuple>;
const kTiles = Object.keys(kDirections) as NormalTile[];

export type NormalTile = keyof typeof kDirections;

export interface NormalProbeOptions {
  forceWebGL: boolean;
  material?: "lambert" | "standard";
  light: THREE.Vector3Tuple;
  normal?: boolean;
  normalScale?: number;
}

export type NormalProbe = Record<NormalTile, number>;

function encodeNormal(
  tile: NormalTile
): string {
  const channels = new THREE.Vector3(...kDirections[tile])
    .normalize()
    .toArray()
    .map((value) => Math.round(((value * 0.5) + 0.5) * 255));

  return `rgb(${channels.join(", ")})`;
}

export async function renderProbe(
  options: NormalProbeOptions
): Promise<NormalProbe> {
  const { forceWebGL, material = "lambert", light, normal = true, normalScale } = options;
  const { length } = kTiles;
  const width = length * kCellPixels;
  const stage = await ProbeStage.open({ forceWebGL, width, height: kCellPixels });
  const materialGroup = normalScale === undefined ? undefined : "relief";
  const view = createView({
    chunkSize: 8,
    layers: ["ground"],
    blocks: kTiles.map((tile, col) => makeBlockDef(col + 1, "cube", {
      name: tile,
      defaultTexture: { col, row: 0 },
      materialGroup
    })),
    materialGroups: materialGroup === undefined ? [] : [{ id: materialGroup, normalScale }],
    rendering: { material }
  });
  view.loadBlockset(
    { id: "atlas", src: "", tileSize: kTileTexels },
    await drawTiles(kTileTexels, kTiles.map(() => "#ffffff")),
    { normal: normal ? await drawTiles(kTileTexels, kTiles.map(encodeNormal)) : undefined }
  );
  for (const x of kTiles.keys()) {
    placeCube(view, "ground", { x, y: 0, z: 0 }, x + 1);
  }
  view.flush();
  const sun = new THREE.DirectionalLight(0xffffff, Math.PI);
  sun.position.set(...light);
  stage.scene.add(view.root, sun, sun.target);
  const camera = new THREE.OrthographicCamera(-length / 2, length / 2, 0.5, -0.5, 0.1, 100);
  camera.position.set(length / 2, 0.5, 10);
  camera.updateMatrixWorld();

  try {
    const pixels = await stage.renderPixels(camera);

    return Object.fromEntries(kTiles.map((tile, index) => [
      tile,
      pixels[((width + (2 * index) + 1) * kCellPixels / 2) * 4]
    ])) as NormalProbe;
  }
  finally {
    view.dispose();
    stage.dispose();
  }
}
