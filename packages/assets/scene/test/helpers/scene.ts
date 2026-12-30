// Import Third-party Dependencies
import { CommandHistory } from "@jolly-pixel/history";

// Import Internal Dependencies
import {
  SceneDocument,
  sceneHistoryRegistration,
  SceneTransform,
  SceneTree,
  type SceneFile,
  type SceneTreeOptions
} from "#src/index.ts";
import type {
  JSONObject,
  SceneCommand,
  SceneComponentJSON,
  SceneEnvironmentJSON,
  SceneFolderJSON,
  SceneNodeJSON,
  ScenePlainActorJSON,
  SceneTemplateJSON,
  SceneTransformJSON
} from "#src/model/types.ts";

// CONSTANTS
export const HISTORY_SCOPE = "scene";
export const HOUSE = { id: "house", kind: "scene" };
export const LIBRARY = { id: "library", kind: "scene" };
export const COOKIE = { id: "texture-1", kind: "pixelart" };
export const DUSK = { id: "dusk", kind: "environment" } as const;
export const ANCHOR = { component: "mesh", key: "object:spawn" };
export const CONNECTION = { signal: "toggled", target: "mesh", method: "show" };

export function at(
  x: number
): SceneTransformJSON {
  return SceneTransform.create({ position: { x, y: 0, z: 0 } });
}

function placed(
  id: string
) {
  return {
    id,
    name: id,
    parentId: null,
    visible: true,
    transform: at(0),
    components: []
  };
}

export function actor(
  id: string,
  overrides: Partial<ScenePlainActorJSON> = {}
): ScenePlainActorJSON {
  return { ...placed(id), ...overrides };
}

export function template(
  id: string,
  overrides: Partial<Omit<SceneTemplateJSON, "kind">> = {}
): SceneTemplateJSON {
  return { kind: "template", ...placed(id), ...overrides };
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
  assets: SceneComponentJSON["assets"] = {}
): SceneComponentJSON {
  return {
    id,
    type: "Light",
    data,
    assets
  };
}

export function bind(
  source: string
) {
  return { component: source, output: "slice" };
}

export function added(
  ...nodes: SceneNodeJSON[]
): Extract<SceneCommand, { action: "node-added"; }> {
  return { action: "node-added", nodes };
}

export function moved(
  id: string,
  parentId: string | null
) {
  return {
    action: "node-moved",
    id,
    parentId,
    transform: at(0)
  } as const;
}

export function sampleNodes(): SceneNodeJSON[] {
  return [
    actor("A", {
      components: [
        component("light", { intensity: 1, color: "#ffffff" }, { cookie: null }),
        component("mesh")
      ]
    }),
    actor("B", { parentId: "A" }),
    folder("H", { parentId: "A" }),
    actor("E", {
      parentId: "H",
      components: [{
        ...component("switch"),
        connections: [
          { ...CONNECTION, id: "inner", target: "light" },
          { ...CONNECTION, id: "outer", target: "bark" }
        ],
        bindings: {
          banks: bind("mesh"),
          foam: bind("bark"),
          shore: bind("P/room/yard"),
          none: null,
          near: { actor: "B" },
          inner: { actor: "P/room" },
          far: { actor: "T" },
          whole: { component: "mesh" }
        }
      }]
    }),
    actor("P", {
      parentId: "A",
      prefab: HOUSE,
      anchor: ANCHOR,
      overrides: {
        actors: { door: { name: "Old door" } },
        components: { pool: { data: { depth: 2 }, bindings: { banks: bind("mesh") } } }
      }
    }),
    actor("C", { layers: 0b100 }),
    folder("F", { locked: true, render: { batch: true } }),
    folder("G", { parentId: "F", visible: false }),
    actor("D", { parentId: "G" }),
    template("T", { exported: true, transform: at(5), components: [component("T-light")] }),
    actor("trunk", { parentId: "T", components: [component("bark")] }),
    folder("props", { parentId: "trunk" }),
    actor("cone", { parentId: "props" }),
    template("U"),
    actor("I", { template: { id: "T" } }),
    actor("R", { template: { id: "rock", scene: LIBRARY } })
  ];
}

export function sceneFile(
  nodes: SceneNodeJSON[] = sampleNodes(),
  environment: SceneEnvironmentJSON = null
): SceneFile {
  return { version: 3, environment, nodes };
}

export function loadedTree(
  nodes?: SceneNodeJSON[],
  options?: SceneTreeOptions
): SceneTree {
  const tree = new SceneTree(options);
  tree.load(sceneFile(nodes));

  return tree;
}

export function ids(
  nodes: Iterable<{ readonly id: string; }>
): string[] {
  return Array.from(nodes, ({ id }) => id);
}

export function historyScene() {
  const document = new SceneDocument();
  document.load(sceneFile());
  const history = new CommandHistory<typeof HISTORY_SCOPE>();
  history.register(sceneHistoryRegistration(document, { scope: HISTORY_SCOPE }));

  return { document, history };
}
