// Import Third-party Dependencies
import type { Infer } from "@jolly-pixel/network";
import * as z from "zod/mini";

// Import Internal Dependencies
import { SceneTransform } from "../model/SceneTransform.ts";
import { SceneGameExport } from "../model/tree/SceneGameExport.ts";
import type { SceneTreeReader } from "../model/tree/SceneTree.ts";
import { isSceneFolder } from "../model/tree/sceneNodes.ts";
import {
  sceneActorSchema,
  sceneEnvironmentSchema,
  sceneFolderSchema,
  sceneTemplateSchema,
  sceneTransformSchema
} from "../model/SceneCommand.schema.ts";
import type {
  SceneActorJSON,
  SceneEnvironmentJSON,
  SceneFolderJSON,
  SceneNodeJSON
} from "../model/types.ts";
import {
  SCENE_FILE_VERSION,
  SCENE_GAME_FILE_VERSION,
  type SceneFile,
  type SceneGameFile
} from "./scene.ts";

// CONSTANTS
const kCompactPlacement = {
  visible: z.optional(z.boolean()),
  transform: z.optional(z.partial(sceneTransformSchema))
};

const kCompactActorSchema = z.extend(sceneActorSchema, kCompactPlacement);

const kCompactTemplateSchema = z.extend(sceneTemplateSchema, kCompactPlacement);

const kCompactFolderSchema = z.extend(sceneFolderSchema, {
  visible: z.optional(z.boolean())
});

const kInlineEnvironmentSchema = z.object({
  fog: z.unknown()
});

const kCompactEnvironmentSchema = z.optional(
  z.union([sceneEnvironmentSchema, kInlineEnvironmentSchema])
);

const kCompactSceneFileSchema = z.object({
  version: z.union([z.literal(2), z.literal(SCENE_FILE_VERSION)]),
  environment: kCompactEnvironmentSchema,
  nodes: z.array(z.union([kCompactFolderSchema, kCompactTemplateSchema, kCompactActorSchema]))
});

const kActorsSceneFileSchema = z.object({
  version: z.literal(1),
  environment: kCompactEnvironmentSchema,
  actors: z.array(kCompactActorSchema)
});

export const compactSceneFileSchema = z.union([
  kCompactSceneFileSchema,
  kActorsSceneFileSchema
]);

export type CompactSceneFile = Infer<typeof kCompactSceneFileSchema>;
type StoredSceneFile = Infer<typeof compactSceneFileSchema>;
type CompactSceneActor = Infer<typeof kCompactActorSchema> | Infer<typeof kCompactTemplateSchema>;
type CompactSceneNode = CompactSceneFile["nodes"][number];

export function sceneFile(
  tree: Pick<SceneTreeReader, "toJSON">
): SceneFile {
  return {
    version: SCENE_FILE_VERSION,
    ...tree.toJSON()
  };
}

export function sceneGameFile(
  tree: SceneTreeReader
): SceneGameFile {
  const game = new SceneGameExport(tree);
  const templates = game.templates();

  return {
    version: SCENE_GAME_FILE_VERSION,
    environment: structuredClone(tree.environment),
    actors: game.actors(),
    ...templates.length === 0 ? {} : { templates }
  };
}

export function compactSceneFile(
  file: SceneFile
): CompactSceneFile {
  const { environment, ...rest } = file;

  return {
    ...rest,
    ...environment === null ? {} : { environment },
    nodes: file.nodes.map(compactNode)
  };
}

export function expandSceneFile(
  stored: StoredSceneFile
): SceneFile {
  const environment = expandEnvironment(stored.environment);
  if (stored.version === 1) {
    return {
      version: SCENE_FILE_VERSION,
      environment,
      nodes: stored.actors.map(expandActor)
    };
  }

  return {
    ...stored,
    version: SCENE_FILE_VERSION,
    environment,
    nodes: stored.nodes.map(expandNode)
  };
}

function expandEnvironment(
  environment: StoredSceneFile["environment"]
): SceneEnvironmentJSON {
  return environment !== undefined && environment !== null && "id" in environment ?
    environment :
    null;
}

function compactNode(
  node: SceneNodeJSON
): CompactSceneNode {
  if (isSceneFolder(node)) {
    const { visible, ...rest } = node;

    return {
      ...rest,
      ...visible ? {} : { visible }
    };
  }

  const { visible, transform, ...rest } = node;
  const compactTransform = SceneTransform.compact(transform);

  return {
    ...rest,
    ...visible ? {} : { visible },
    ...Object.keys(compactTransform).length === 0 ? {} : { transform: compactTransform }
  };
}

function expandNode(
  compact: CompactSceneNode
): SceneNodeJSON {
  return isSceneFolder(compact) ?
    expandFolder(compact) :
    expandActor(compact);
}

function expandFolder(
  compact: Infer<typeof kCompactFolderSchema>
): SceneFolderJSON {
  return {
    ...compact,
    visible: compact.visible ?? true
  };
}

function expandActor(
  compact: CompactSceneActor
): SceneActorJSON {
  return {
    ...compact,
    visible: compact.visible ?? true,
    transform: SceneTransform.create(compact.transform)
  };
}
