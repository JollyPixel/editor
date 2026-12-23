// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  mrt,
  normalView,
  output,
  vec4
} from "three/tsl";

// Import Internal Dependencies
import { voxelTransparencyPass } from "../../../../src/view/postprocess/VoxelTransparencyPassNode.ts";
import type { BlockAlphaMode, BlockSide } from "../../../../src/document/blocks/BlockSurface.ts";
import { makeBlockDef } from "../../../helpers/blocks.ts";
import {
  chunkGroup,
  createView,
  placeCube
} from "../../../helpers/view.ts";
import {
  drawTiles,
  ProbeStage,
  pulledChunks
} from "./ProbeStage.ts";
import { renderFrames } from "./renderFrames.ts";

// CONSTANTS
const kSize = 32;
const kSettleFrames = 6;
const kGlassId = 1;
const kBlueGlassId = 2;
const kStoneId = 3;

export interface TransparencyProbeOptions {
  forceWebGL: boolean;
  alpha: number;
  mode?: BlockAlphaMode;
  side?: BlockSide;
  cull?: boolean;
  count?: number;
  reverse?: boolean;
  startZ?: number;
  spacing?: number;
  colored?: boolean;
  reverseDrawOrder?: boolean;
  hole?: boolean;
  backing?: boolean;
  occluder?: boolean;
  resize?: boolean;
  failDraw?: boolean;
  samples?: number;
  tint?: number;
  normals?: boolean;
  gray?: number;
  lights?: {
    ambient: number;
    directional: number;
  };
  hideAfterFirstFrame?: boolean;
  attachmentBlending?: boolean;
}

async function makeGlassView(
  options: TransparencyProbeOptions
) {
  const {
    alpha,
    mode: alphaMode = "blend",
    side = "double",
    cull: cullCoveredFaces = true,
    gray = 255,
    colored = false
  } = options;
  const colors: Record<string, number> = {
    atlas: colored ? 0xff0000 : 0xffffff,
    other: colored ? 0x0000ff : 0xffffff,
    stone: 0x00ff00
  };
  const other = { blocksetId: "other", col: 0, row: 0 };
  const surface = { alphaMode, side, cullCoveredFaces };
  const view = createView({
    chunkSize: 4,
    layers: ["test"],
    rendering: {
      customizer(material, blocksetId) {
        if (!options.lights) {
          material.emissive.set(colors[blocksetId]);
          material.color.setRGB(0, 0, 0);
        }
      }
    },
    blocks: [
      makeBlockDef(kGlassId, "cube", {
        ...surface,
        faceTextures: options.hole ? { [options.reverse ? "back" : "front"]: other } : {},
        defaultTexture: { blocksetId: "atlas", col: 0, row: 0 }
      }),
      makeBlockDef(kBlueGlassId, "cube", {
        ...surface,
        alphaMode: "blend",
        defaultTexture: other
      }),
      makeBlockDef(kStoneId, "cube", {
        defaultTexture: { blocksetId: "stone", col: 0, row: 0 }
      })
    ]
  });
  const glass = `rgba(${gray}, ${gray}, ${gray}, ${alpha})`;
  for (const [id, color] of [
    ["atlas", glass],
    ["other", options.hole ? "transparent" : glass],
    ["stone", "white"]
  ]) {
    view.loadBlockset({ id, src: "", tileSize: 1 }, await drawTiles(1, [color]));
  }
  if (options.backing) {
    placeCube(view, "test", { x: 0, y: 0, z: options.reverse ? 1 : -1 }, kStoneId);
  }
  const { count = 1, startZ = 0, spacing = 1 } = options;
  for (let index = 0; index < count; index++) {
    const blockId = colored && index % 2 === 1 ? kBlueGlassId : kGlassId;
    placeCube(view, "test", { x: 0, y: 0, z: startZ + (index * spacing) }, blockId);
  }
  view.flush();

  return view;
}

function captureState(
  { renderer, target, scene }: ProbeStage
): () => void {
  const { background } = scene;
  const clearColor = renderer.getClearColor(new THREE.Color());
  const clearAlpha = renderer.getClearAlpha();

  return () => {
    if (renderer.getRenderTarget() !== target ||
      scene.background !== background ||
      !renderer.getClearColor(new THREE.Color()).equals(clearColor) ||
      renderer.getClearAlpha() !== clearAlpha ||
      renderer.toneMapping !== THREE.NoToneMapping ||
      !renderer.autoClear || !renderer.opaque || !renderer.transparent ||
      renderer.getMRT() !== null) {
      throw new Error("Compositing did not restore renderer state.");
    }
  };
}

export async function renderProbe(
  options: TransparencyProbeOptions
): Promise<number[]> {
  const { forceWebGL, reverse = false, lights, tint } = options;
  const stage = await ProbeStage.open({ forceWebGL, width: kSize, height: kSize });
  const { renderer, target, scene } = stage;
  if (options.attachmentBlending === false) {
    Object.assign(
      renderer.backend,
      forceWebGL ? { drawBuffersIndexedExt: null } : { compatibilityMode: true }
    );
  }
  const view = await makeGlassView(options);
  const chunks = pulledChunks(view);
  if (options.reverseDrawOrder) {
    chunkGroup(view).children.reverse();
  }
  scene.add(view.root);
  if (lights) {
    const directional = new THREE.DirectionalLight(0xffffff, lights.directional);
    directional.position.set(10, 20, 10);
    scene.add(new THREE.AmbientLight(0xffffff, lights.ambient), directional);
  }
  if (options.occluder) {
    const occluder = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicNodeMaterial({ color: 0x00ff00, side: THREE.DoubleSide })
    );
    occluder.position.set(0.5, 0.5, reverse ? -1 : 7);
    scene.add(occluder);
  }
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.set(0.5, 0.5, reverse ? -10 : 10);
  camera.lookAt(0.5, 0.5, 0.5);
  camera.updateMatrixWorld();
  const transparency = voxelTransparencyPass(scene, camera, { samples: options.samples ?? 4 });
  if (options.normals) {
    transparency.setMRT(mrt({ output, normal: normalView }));
  }
  const pipeline = new THREE.RenderPipeline(
    renderer,
    tint === undefined ? transparency : transparency.mul(vec4(tint, tint, tint, 1))
  );
  pipeline.outputColorTransform = false;
  const verifyRenderer = captureState(stage);

  function verifyState(): void {
    verifyRenderer();
    for (const { material } of chunks) {
      const { blending, depthWrite, transparent } = material as THREE.Material;
      if (blending !== THREE.NormalBlending || depthWrite === transparent) {
        throw new Error("Compositing did not restore material state.");
      }
    }
  }

  async function render(
    frames = 1
  ): Promise<void> {
    await renderFrames(renderer, frames, () => pipeline.render());
    verifyState();
  }

  const failure = new Error("Injected draw failure");
  function renderObject(): never {
    throw failure;
  }

  try {
    if (options.failDraw) {
      renderer.setRenderObjectFunction(renderObject);
      const caught = await render().catch((error: unknown) => error);
      if (caught !== failure || renderer.getRenderObjectFunction() !== renderObject) {
        throw new Error("Compositing did not preserve the draw failure and callback.");
      }
      verifyState();
      renderer.setRenderObjectFunction(null);
    }
    await render();
    if (options.hideAfterFirstFrame) {
      view.root.visible = false;
      await render();
    }
    if (options.resize) {
      renderer.setSize(kSize * 2, kSize * 2);
      target.setSize(kSize * 2, kSize * 2);
      await render(kSettleFrames + 2);
      if (transparency.renderTarget.width !== kSize * 2) {
        throw new Error("The pass did not adopt the settled size.");
      }
    }
    const center = target.width / 2;

    return Array.from(
      await renderer.readRenderTargetPixelsAsync(target, center, center, 1, 1)
    );
  }
  finally {
    view.dispose();
    pipeline.dispose();
    stage.dispose();
  }
}
