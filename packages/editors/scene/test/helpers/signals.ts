// Import Third-party Dependencies
import {
  SceneDocument,
  type SceneComponentJSON,
  type SceneConnectionJSON
} from "@jolly-pixel/asset.scene/client";
import type {
  ComponentSignals,
  DeclaredMember,
  NamedSceneComponentPackage,
  SceneComponentKind
} from "@jolly-pixel/asset.scene/contract";

// Import Internal Dependencies
import { component } from "./levels.ts";
import { createSceneComponents } from "./sceneComponents.ts";
import { createSceneEditing } from "./sceneEditing.ts";

// CONSTANTS
export const SIGNALS_SCRIPT = { id: "signals", kind: "script" };
export const ALARM = { script: SIGNALS_SCRIPT, name: "alarm" };
const kForce = { name: "force", type: "number" };
const kNoise = { name: "noise", type: "" };
const kGameSignals: DeclaredMember[] = [{ key: "alarm", params: [kForce] }];
const kPackage: NamedSceneComponentPackage = ["signals", {
  components: [
    kind("Lever", { signals: [{ key: "pulled", params: [kForce] }], methods: [] }),
    kind("Door", {
      signals: [],
      methods: [{ key: "open", params: [kForce] }, { key: "slam", params: [kForce, kNoise] }]
    }),
    kind("Bell", undefined, { ring: () => undefined }),
    kind("Loading", null),
    kind("Rock")
  ]
}];

function kind(
  type: string,
  signals?: ComponentSignals | null,
  methods?: SceneComponentKind["definition"]["methods"]
): SceneComponentKind {
  return {
    definition: {
      type,
      parse: (data) => data,
      create: () => null,
      methods
    },
    label: type,
    category: "logic",
    form: () => [],
    ...signals === undefined ? {} : { signals: () => signals }
  };
}

export function wired(
  id: string,
  type: string,
  connections: SceneConnectionJSON[] = []
): SceneComponentJSON {
  return {
    ...component(id, type),
    ...connections.length === 0 ? {} : { connections }
  };
}

export type SignalLevel = ReturnType<typeof createSceneEditing> & {
  level: SceneDocument;
  house: SceneDocument;
};

export function signalLevel(
  connections: SceneConnectionJSON[] = []
): SignalLevel {
  const house = new SceneDocument();
  house.addActor({
    id: "gate",
    name: "Gate",
    components: [wired("hinge", "Door"), wired("rock", "Rock")]
  });
  house.addActor({
    id: "handle",
    name: "Handle",
    components: [
      wired("grip", "Lever", [{ id: "kit", signal: "pulled", target: "hinge", method: "open" }])
    ]
  });
  const level = new SceneDocument();
  level.addActor({ id: "lever", name: "Lever", components: [wired("pull", "Lever", connections)] });
  level.addActor({
    id: "door",
    name: "Door",
    components: [wired("leaf", "Door"), wired("bell", "Bell")]
  });
  level.addActor({ id: "home", name: "House", prefab: { id: "house", kind: "scene" } });
  const editing = createSceneEditing(level, {
    scenes: { house },
    components: createSceneComponents(kPackage),
    picked: SIGNALS_SCRIPT,
    assets: {
      resolve: () => null,
      ready: () => Promise.resolve(),
      gameSignals: ({ id }) => (id === SIGNALS_SCRIPT.id ? kGameSignals : null)
    }
  });

  return {
    ...editing,
    level,
    house
  };
}
