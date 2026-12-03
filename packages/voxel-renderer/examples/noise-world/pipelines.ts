// Import Third-party Dependencies
import type { PostProcessing } from "@jolly-pixel/backend.three";
import { voxelTransparencyPass } from "@jolly-pixel/voxel.renderer";
import type * as THREE from "three/webgpu";
import {
  mrt,
  output,
  pass,
  rtt,
  velocity
} from "three/tsl";
import { traa } from "three/addons/tsl/display/TRAANode.js";

// CONSTANTS
const kAliased = { samples: 0 };

export interface ScenePipelines {
  readonly antialiased: PostProcessing;
  readonly aliased: PostProcessing | null;
}

export function opaqueWaterPipelines(): ScenePipelines {
  return {
    antialiased: ({ scene, camera }) => {
      const scenePass = pass(scene, camera, kAliased);

      return temporalAntialiasing(
        scenePass,
        scenePass.getTextureNode("output"),
        camera
      );
    },
    aliased: null
  };
}

export function blendedWaterPipelines(): ScenePipelines {
  return {
    antialiased: ({ scene, camera }) => {
      const scenePass = voxelTransparencyPass(scene, camera, kAliased);

      return temporalAntialiasing(scenePass, rtt(scenePass), camera);
    },
    aliased: ({ scene, camera }) => voxelTransparencyPass(scene, camera)
  };
}

function temporalAntialiasing(
  scenePass: THREE.PassNode,
  beauty: THREE.TextureNode,
  camera: THREE.Camera
): THREE.Node {
  scenePass.setMRT(mrt({
    output,
    velocity
  }));

  return traa(
    beauty,
    scenePass.getTextureNode("depth"),
    scenePass.getTextureNode("velocity"),
    camera
  );
}
