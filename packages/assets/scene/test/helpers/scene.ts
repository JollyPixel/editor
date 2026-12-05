// Import Third-party Dependencies
import type { NetworkCommandHeader } from "@jolly-pixel/network";

// Import Internal Dependencies
import { SceneTransform } from "#src/model/SceneTransform.ts";
import {
  SceneTree,
  type SceneTreeOptions
} from "#src/model/tree/SceneTree.ts";
import type { SceneFile } from "#src/asset/scene.ts";
import type {
  AssetReferenceJSON,
  JSONObject,
  SceneEnvironmentJSON,
  SceneCommand,
  SceneComponentJSON,
  SceneFolderJSON,
  SceneNodeJSON,
  ScenePlainActorJSON,
  SceneSnapshot,
  SceneTemplateJSON
} from "#src/model/types.ts";
import type { SceneNetworkCommand } from "#src/network/types.ts";

let seq = 0;

export function actor(
  id: string,
  overrides: Partial<ScenePlainActorJSON> = {}
): ScenePlainActorJSON {
  return {
    id,
    name: id,
    parentId: null,
    visible: true,
    transform: SceneTransform.create(),
    components: [],
    ...overrides
  };
}

export function template(
  id: string,
  overrides: Partial<Omit<SceneTemplateJSON, "kind">> = {}
): SceneTemplateJSON {
  return {
    kind: "template",
    id,
    name: id,
    parentId: null,
    visible: true,
    transform: SceneTransform.create(),
    components: [],
    ...overrides
  };
}

export function folder(
  id: string,
  overrides: Partial<Omit<SceneFolderJSON, "kind">> = {}
): SceneFolderJSON {
  return {
    kind: "folder",
    id,
    name: id,
    parentId: null,
    visible: true,
    ...overrides
  };
}

export function component(
  id: string,
  data: JSONObject = {},
  assets: Record<string, AssetReferenceJSON | null> = {}
): SceneComponentJSON {
  return {
    id,
    type: "Light",
    data,
    assets
  };
}

export function snapshot(
  nodes: SceneNodeJSON[],
  environment: SceneEnvironmentJSON = null
): SceneSnapshot {
  return {
    environment,
    nodes
  };
}

export function sceneFile(
  nodes: SceneNodeJSON[],
  environment: SceneEnvironmentJSON = null
): SceneFile {
  return {
    version: 3,
    ...snapshot(nodes, environment)
  };
}

export function loadedTree(
  nodes: SceneNodeJSON[],
  options: SceneTreeOptions = {}
): SceneTree {
  const tree = new SceneTree(options);
  tree.load(snapshot(nodes));

  return tree;
}

export function treeIds(
  tree: { nodeIds(): Iterable<string>; }
): string[] {
  return [...tree.nodeIds()];
}

export function networkCommand<T extends SceneCommand>(
  command: T,
  overrides: Partial<NetworkCommandHeader> = {}
): T & SceneNetworkCommand {
  seq++;

  return {
    ...command,
    clientId: "client-A",
    seq,
    timestamp: 1000 + seq,
    ...overrides
  } as T & SceneNetworkCommand;
}

export function sampleActors(): ScenePlainActorJSON[] {
  return [
    actor("A", {
      components: [
        component("light", { intensity: 1, color: "#ffffff" }, { cookie: null }),
        component("mesh")
      ]
    }),
    actor("B", { parentId: "A" }),
    actor("C")
  ];
}
