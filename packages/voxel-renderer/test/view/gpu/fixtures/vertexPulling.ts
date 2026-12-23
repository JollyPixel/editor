// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  attribute,
  float,
  mrt,
  normalWorld,
  output,
  uv,
  vec4,
  velocity
} from "three/tsl";

// Import Internal Dependencies
import type { BlockShapeID } from "../../../../src/document/blocks/shape/BlockShape.ts";
import type { VoxelView } from "../../../../src/view/VoxelView.ts";
import {
  enableVertexPulling,
  PulledChunkMesh,
  type PulledChunkGeometry
} from "../../../../src/view/meshing/index.ts";
import { makeBlockDef } from "../../../helpers/blocks.ts";
import { expandPulled } from "../../../helpers/pulledFaces.ts";
import { chunkGroup, createView } from "../../../helpers/view.ts";
import {
  drawTexture,
  ProbeStage,
  pulledChunks
} from "./ProbeStage.ts";
import { renderFrames } from "./renderFrames.ts";

// CONSTANTS
const kSize = 64;
const kAtlasTexels = 8;
const kShapes: BlockShapeID[] = [
  "cube",
  "slabBottom",
  "slabTop",
  "poleY",
  "pole",
  "ramp",
  "rampCornerInner",
  "rampCornerOuter",
  "stair",
  "stairCornerInner",
  "stairCornerOuter"
];
const kEyes = {
  above: [9, 7, 10],
  inside: [3, 2.5, 9],
  below: [-3, -4, -2],
  orthographic: [-8, 10, 12]
} satisfies Record<string, THREE.Vector3Tuple>;

export interface ParityOptions {
  forceWebGL: boolean;
  expanded?: boolean;
  singleDrawMaxFaces?: number;
  regions?: "off" | "world";
  channel: "uv" | "normal" | "shade" | "faceShade" | "lit" | "velocity";
  view?: keyof typeof kEyes;
  ambientOcclusion?: boolean;
  multisampled?: boolean;
}

export interface ParityFrame {
  pixels: number[];
  triangles: number;
  calls: number;
  drawsIndirect: boolean;
}

function probeMaterial(
  channel: ParityOptions["channel"],
  pulled: PulledChunkGeometry | null
): THREE.NodeMaterial {
  const material = channel === "lit" ?
    new THREE.MeshLambertNodeMaterial() :
    new THREE.MeshBasicNodeMaterial();
  const inputs = pulled === null ?
    {
      uv: uv(),
      brightness: attribute<"vec4">("normal", "vec4").w,
      faceBrightness: attribute<"float">("faceShade", "float")
    } :
    enableVertexPulling(material, pulled.templates);
  const { brightness, faceBrightness } = inputs;
  const white = vec4(float(1));
  material.colorNode = {
    uv: vec4(inputs.uv, float(0), float(1)),
    normal: vec4(normalWorld.mul(0.5).add(0.5), float(1)),
    shade: vec4(brightness, brightness, brightness, float(1)),
    faceShade: vec4(faceBrightness, faceBrightness, faceBrightness, float(1)),
    lit: white,
    velocity: white
  }[channel];

  return material;
}

function makeProbeMeshes(
  view: VoxelView,
  { expanded, channel }: ParityOptions
): THREE.Group {
  const probes = new THREE.Group();
  for (const { geometry, position, visible } of pulledChunks(view)) {
    if (!visible) {
      continue;
    }
    const mesh = expanded ?
      new THREE.Mesh(expandPulled(geometry), probeMaterial(channel, null)) :
      new PulledChunkMesh(geometry, probeMaterial(channel, geometry));
    mesh.position.copy(position);
    mesh.castShadow = channel === "lit";
    mesh.receiveShadow = channel === "lit";
    probes.add(mesh);
  }
  chunkGroup(view).visible = false;

  return probes;
}

async function makeParityView(
  options: ParityOptions
): Promise<VoxelView> {
  const view = createView({
    chunkSize: options.regions === undefined ? 8 : 4,
    rendering: { regions: options.regions },
    lighting: { ambientOcclusion: options.ambientOcclusion ? 1 : 0 },
    blocks: kShapes.map((shapeId, index) => makeBlockDef(index + 1, shapeId, {
      defaultTexture: { col: index % 4, row: Math.floor(index / 4) }
    }))
  });
  view.loadBlockset(
    { id: "atlas", src: "", tileSize: 2 },
    await drawTexture(kAtlasTexels, kAtlasTexels, () => undefined)
  );
  const layer = view.document.world.addLayer("parity");

  function fill(
    y: number,
    from: number,
    to: number
  ): void {
    for (let x = from; x < to; x++) {
      for (let z = from; z < to; z++) {
        layer.writeVoxelAt({ x, y, z }, { blockId: 1, transform: 0 });
      }
    }
  }

  fill(0, 0, 6);
  for (const index of kShapes.keys()) {
    layer.writeVoxelAt(
      { x: index % 4, y: 1, z: Math.floor(index / 4) * 2 },
      { blockId: index + 1, transform: (index * 5) % 24 }
    );
  }
  layer.writeVoxelAt({ x: 1, y: 2, z: 0 }, { blockId: 1, transform: 0 });
  if (options.channel === "lit") {
    fill(4, 1, 4);
  }
  view.flush();
  view.rendering.singleDrawMaxFaces = options.singleDrawMaxFaces ?? 0;

  return view;
}

function parityCamera(
  view: keyof typeof kEyes
): THREE.Camera {
  const camera = view === "orthographic" ?
    new THREE.OrthographicCamera(-6, 6, 6, -6, 0.1, 100) :
    new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(...kEyes[view]);
  camera.lookAt(2.5, 1, 2.5);
  camera.updateMatrixWorld();

  return camera;
}

export async function renderProbe(
  options: ParityOptions
): Promise<ParityFrame> {
  const { channel, multisampled = false } = options;
  const lit = channel === "lit";
  const moving = channel === "velocity";
  const stage = await ProbeStage.open({
    forceWebGL: options.forceWebGL,
    width: kSize,
    height: kSize,
    target: {
      count: moving ? 2 : 1,
      type: moving || multisampled ? THREE.HalfFloatType : THREE.FloatType,
      samples: multisampled ? 4 : 0
    }
  });
  const { renderer, target, scene } = stage;
  renderer.shadowMap.enabled = lit;
  if (moving) {
    target.textures[0].name = "output";
    target.textures[1].name = "velocity";
    renderer.setMRT(mrt({ output, velocity }));
  }
  const view = await makeParityView(options);
  const probes = makeProbeMeshes(view, options);
  scene.background = new THREE.Color(0x102030);
  const directional = new THREE.DirectionalLight(0xffffff, 2);
  directional.position.set(3, 8, 5);
  directional.castShadow = lit;
  Object.assign(directional.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  scene.add(probes, new THREE.AmbientLight(0xffffff, 0.8), directional);
  const camera = parityCamera(options.view ?? "above");

  try {
    let frame = 0;
    await renderFrames(renderer, 3, () => {
      frame++;
      if (moving && frame === 3) {
        camera.position.set(8, 7.5, 11);
        camera.lookAt(2.5, 1, 2.5);
        camera.updateMatrixWorld();
      }
      renderer.render(scene, camera);
    });
    const { triangles, drawCalls: calls } = renderer.info.render;
    const values = await renderer.readRenderTargetPixelsAsync(
      target,
      0,
      0,
      kSize,
      kSize,
      moving ? 1 : 0
    );
    const scale = moving ? kSize * 2 : 1024;

    return {
      pixels: Array.from(values, (value) => Math.round(
        (values instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat(value) : value) * scale
      )),
      triangles,
      calls,
      drawsIndirect: renderer.hasFeature("indirect-first-instance")
    };
  }
  finally {
    view.dispose();
    stage.dispose();
  }
}
