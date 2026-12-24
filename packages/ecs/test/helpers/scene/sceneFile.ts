// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import type {
  JSONObject,
  SceneActorFile,
  SceneComponentFile,
  ScenePrefabFile,
  ScenePrefabs,
  SceneTemplateFile
} from "../../../src/systems/scene/file/index.ts";

export function createActorFile(
  id: string,
  overrides: Partial<SceneActorFile> = {}
): SceneActorFile {
  return {
    id,
    name: id,
    parentId: null,
    visible: true,
    transform: transformAt(0, 0, 0),
    components: [],
    ...overrides
  };
}

export function transformAt(
  x: number,
  y: number,
  z: number
): SceneActorFile["transform"] {
  return {
    position: { x, y, z },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 }
  };
}

export function createPrefabInstance(
  id: string,
  sceneId: string,
  overrides?: SceneActorFile["overrides"]
): SceneActorFile {
  return createActorFile(id, {
    prefab: { id: sceneId, kind: "scene" },
    overrides
  });
}

export function createComponentFile(
  id: string,
  type: string,
  data: JSONObject = {},
  assets: Record<string, AssetReferenceData | null> = {}
): SceneComponentFile {
  return { id, type, data, assets };
}

export function createTemplateFile(
  id: string,
  content: Partial<SceneTemplateFile> = {}
): SceneTemplateFile {
  return {
    id,
    name: id,
    components: [],
    actors: [],
    ...content
  };
}

export function createPrefabs(
  scenes: Readonly<Record<string, SceneActorFile[] | ScenePrefabFile>>
): ScenePrefabs {
  return {
    find: (sceneId) => {
      const scene = scenes[sceneId] ?? null;

      return Array.isArray(scene) ? { actors: scene } : scene;
    }
  };
}
