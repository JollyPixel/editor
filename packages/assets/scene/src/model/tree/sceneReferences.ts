// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type {
  AssetReferenceJSON,
  SceneActorView,
  SceneConnectionBodyView,
  SceneOverridesView
} from "../types.ts";
import type { SceneTreeReader } from "./SceneTree.ts";
import { isSceneTemplate } from "./sceneNodes.ts";

type AssetSlotsView = SceneActorView["components"][number]["assets"];

export function sceneAssetReferences(
  tree: Pick<SceneTreeReader, "environment" | "actors">
): AssetReferenceJSON[] {
  const references = new Map<string, AssetReferenceJSON>();
  const sources = [
    ...tree.environment === null ? [] : [tree.environment],
    ...Array.from(tree.actors()).flatMap((actor) => {
      const overridden = Object.values(actor.overrides?.components ?? {});
      const slots: AssetSlotsView[] = [
        ...actor.components.map(({ assets }) => assets),
        ...overridden.flatMap(({ assets }) => (assets === undefined ? [] : [assets]))
      ];
      const connections = [
        ...actor.components.flatMap((component) => component.connections ?? []),
        ...overridden.flatMap((entry) => Object.values(entry.connections ?? {}))
      ];

      return [
        ...actor.prefab === undefined ? [] : [actor.prefab],
        ...actor.template?.scene === undefined ? [] : [actor.template.scene],
        ...slots.flatMap(
          (assets) => Object.values(assets).filter((reference) => reference !== null)
        ),
        ...connections.flatMap((connection) => (
          connection === null ? [] : Systems.SceneConnection.from(connection).gameSignal?.script ?? []
        ))
      ];
    })
  ];
  for (const { id, kind } of sources) {
    references.set(`${kind}:${id}`, {
      id,
      kind
    });
  }

  return [...references.values()];
}

export function rebindActor(
  actor: SceneActorView,
  idMap: ReadonlyMap<string, string>
): SceneActorView {
  const components = actor.components.map((component) => {
    return {
      ...component,
      assets: remapSlots(component.assets, idMap),
      ...component.connections === undefined ? {} : {
        connections: component.connections.map(
          (connection) => remapScript(connection, idMap)
        )
      }
    };
  });
  if (isSceneTemplate(actor)) {
    return {
      ...actor,
      components
    };
  }

  return {
    ...actor,
    ...actor.prefab === undefined ? {} : { prefab: remapReference(actor.prefab, idMap) },
    ...actor.template?.scene === undefined ? {} : {
      template: {
        ...actor.template,
        scene: remapReference(actor.template.scene, idMap)
      }
    },
    ...actor.overrides === undefined ? {} : { overrides: rebindOverrides(actor.overrides, idMap) },
    components
  };
}

function rebindOverrides(
  overrides: SceneOverridesView,
  idMap: ReadonlyMap<string, string>
): SceneOverridesView {
  if (overrides.components === undefined) {
    return overrides;
  }

  return {
    ...overrides,
    components: Object.fromEntries(
      Object.entries(overrides.components).map(([path, entry]) => [
        path,
        {
          ...entry,
          ...entry.assets === undefined ? {} : { assets: remapSlots(entry.assets, idMap) },
          ...entry.connections === undefined ? {} : {
            connections: Systems.mapFilled(
              entry.connections,
              (connection) => remapScript(connection, idMap)
            )
          }
        }
      ])
    )
  };
}

function remapScript<TConnection extends SceneConnectionBodyView>(
  connection: TConnection,
  idMap: ReadonlyMap<string, string>
): TConnection {
  return Systems.SceneConnection.from(connection)
    .mapScript((script) => remapReference(script, idMap))
    .toFile();
}

function remapSlots(
  assets: AssetSlotsView,
  idMap: ReadonlyMap<string, string>
): AssetSlotsView {
  return Systems.mapFilled(assets, (reference) => remapReference(reference, idMap));
}

function remapReference<TReference extends AssetReferenceJSON>(
  reference: Readonly<TReference>,
  idMap: ReadonlyMap<string, string>
): TReference {
  return {
    ...reference,
    id: idMap.get(reference.id) ?? reference.id
  };
}
