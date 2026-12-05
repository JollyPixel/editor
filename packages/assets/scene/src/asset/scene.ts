// Import Third-party Dependencies
import type { AssetKindDescriptor } from "@jolly-pixel/asset-server";
import { randomId } from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import { SCENE_KIND } from "../model/kinds.ts";
import { SceneTransform } from "../model/SceneTransform.ts";
import type {
  JSONObject,
  SceneActorJSON,
  SceneEnvironmentJSON,
  SceneSnapshot,
  SceneTemplateGameJSON,
  SceneTransformJSON
} from "../model/types.ts";
import { SCENE_ICON } from "./icons.ts";
import { SCENE_CAPABILITIES } from "./capabilities.ts";

// CONSTANTS
export const SCENE_COMMAND = "scene.command";
export const SCENE_EXTENSION = ".scene.json";
export const SCENE_FILE_VERSION = 3;
export const SCENE_GAME_FILE_VERSION = 1;
export const SCENE_SELECTION_PRESENCE_KEY = "actor";
const kCameraPosition = { x: 0, y: 2, z: 6 };
const kCameraPitch = -Math.atan2(kCameraPosition.y, kCameraPosition.z) * 180 / Math.PI;

export const SCENE_ASSET: AssetKindDescriptor = {
  kind: SCENE_KIND,
  label: "Scene",
  extension: SCENE_EXTENSION,
  icon: SCENE_ICON,
  capabilities: SCENE_CAPABILITIES
};

export type SceneFile = SceneSnapshot & {
  version: typeof SCENE_FILE_VERSION;
};

export interface SceneGameFile {
  version: typeof SCENE_GAME_FILE_VERSION;
  environment: SceneEnvironmentJSON;
  actors: SceneActorJSON[];
  templates?: SceneTemplateGameJSON[];
}

export function createSceneFile(): SceneFile {
  return {
    version: SCENE_FILE_VERSION,
    environment: null,
    nodes: []
  };
}

export function createStarterSceneFile(): SceneFile {
  return {
    version: SCENE_FILE_VERSION,
    environment: null,
    nodes: [
      seedActor("Main Camera", "Camera", { projectionMode: "perspective" }, {
        position: kCameraPosition,
        rotation: { x: kCameraPitch, y: 0, z: 0 }
      }),
      seedActor("Sun", "Light", { kind: "directional", castShadow: true }, {
        position: { x: 0, y: 10, z: 0 },
        rotation: { x: -50, y: 30, z: 0 }
      }),
      seedActor("Sky", "Light", { kind: "hemisphere" })
    ]
  };
}

function seedActor(
  name: string,
  type: string,
  data: JSONObject,
  transform: Partial<SceneTransformJSON> = {}
): SceneActorJSON {
  return {
    id: randomId(),
    name,
    parentId: null,
    visible: true,
    transform: SceneTransform.create(transform),
    components: [{
      id: randomId(),
      type,
      data,
      assets: {}
    }]
  };
}
