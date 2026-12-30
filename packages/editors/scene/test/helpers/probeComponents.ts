// Import Third-party Dependencies
import { AssetType } from "@jolly-pixel/asset";
import type { SceneDocument } from "@jolly-pixel/asset.scene/client";
import type { NamedSceneComponentPackage } from "@jolly-pixel/asset.scene/contract";
import {
  ActorComponent,
  Systems,
  type Actor
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  createSceneBinding,
  type TestBindingOptions
} from "./sceneBinding.ts";
import {
  at,
  SPAWN
} from "./levels.ts";

type ProbeDefinition = Systems.ComponentDefinition<string, Probe>;

export class Probe extends ActorComponent {
  label: string;

  constructor(
    actor: Actor,
    options: { label: string; }
  ) {
    super({ actor, typeName: "Probe" });
    this.label = options.label;
  }
}

// CONSTANTS
const kRebuilt: ProbeDefinition = {
  type: "Rebuilt",
  parse: ({ label }) => (typeof label === "string" ? label : "none"),
  create: (actor, label) => actor.addComponentAndGet(Probe, { label })
};
const kPatched: ProbeDefinition = {
  ...kRebuilt,
  type: "Patched",
  apply: (probe, label) => {
    probe.label = label;
  }
};
const kSpawn: Systems.ComponentAnchor = {
  key: SPAWN.key,
  label: "Spawn",
  kind: "object",
  pose: { position: at(5), rotation: at(0, 90) }
};
const kAnchored: ProbeDefinition = {
  ...kRebuilt,
  type: "Anchored",
  anchors: () => {
    return {
      list: () => [kSpawn],
      subscribe: () => () => undefined
    };
  }
};

const kScriptType = new AssetType<string>("script");

export const ANCHORED_COMPONENTS: NamedSceneComponentPackage = [
  "probe",
  {
    components: [
      {
        definition: {
          ...kAnchored,
          assets: { map: new AssetType<unknown>("voxelmap") }
        },
        label: "Anchored",
        category: "3d",
        icon: "actor",
        form: () => [],
        anchorAsset: "map"
      }
    ]
  }
];

export const SCRIPTED_COMPONENTS: NamedSceneComponentPackage = [
  "scripted",
  {
    components: [
      {
        definition: {
          type: "Scripted",
          assets: { script: kScriptType },
          parse: ({ behavior }) => {
            return { behavior: typeof behavior === "string" ? behavior : "" };
          },
          create: () => null
        },
        label: "Scripted",
        category: "logic",
        form: () => [],
        problems: ({ behavior }, assets) => {
          const only = assets.resolve("script");

          return only === null || behavior === only ? [] : [
            {
              message: "No behavior picked.",
              fix: {
                label: `Use ${only}`,
                data: { behavior: only },
                automatic: true
              }
            }
          ];
        }
      }
    ]
  }
];

export function createProbeBinding(
  document: SceneDocument,
  options?: TestBindingOptions
) {
  return createSceneBinding(
    document,
    new Systems.ComponentDefinitions().register(kPatched, kRebuilt, kAnchored),
    options
  );
}
