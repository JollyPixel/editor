// Import Third-party Dependencies
import {
  insertedBefore,
  withBefore
} from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import { ownedCopy } from "../ownedCopy.ts";
import { isPlainId } from "../sceneLimits.ts";
import { SceneBefore } from "./SceneBefore.ts";
import {
  existing,
  type SceneCommandSpecs
} from "./SceneCommandSpec.ts";
import { SceneCommandTarget } from "./SceneCommandTarget.ts";
import { SceneValueRef } from "./SceneValueRef.ts";

export const CONNECTION_COMMANDS: SceneCommandSpecs<"connection-added" | "connection-removed"> = {
  "connection-added": {
    slot: (tree, { componentId, connection, beforeId }) => beforeId === undefined || (
      beforeId !== connection.id &&
      tree.connection(componentId, beforeId) !== undefined
    ),
    accepts: (tree, { componentId, connection }) => tree.componentOwner(componentId) !== undefined &&
      isPlainId(connection.id) &&
      tree.connection(componentId, connection.id) === undefined,
    apply: (store, { componentId, connection, beforeId }) => store.updateComponent(
      componentId,
      (component) => {
        return {
          ...component,
          connections: insertedBefore(
            component.connections ?? [],
            structuredClone(connection),
            beforeId
          )
        };
      }
    ),
    before: (tree, { componentId }) => SceneBefore.component(tree, componentId),
    writes: ({ componentId, connection }) => [SceneValueRef.connection(componentId, connection.id)],
    target: (tree, { componentId }) => SceneCommandTarget.ownedComponent(tree, componentId),
    invert: (_tree, { componentId, connection }) => [{
      action: "connection-removed",
      componentId,
      id: connection.id
    }],
    label: () => "Connect signal"
  },
  "connection-removed": {
    accepts: (tree, { componentId, id }) => tree.connection(componentId, id) !== undefined,
    apply: (store, { componentId, id }) => store.updateComponent(componentId, (component) => {
      const { connections = [], ...rest } = component;
      const kept = connections.filter((connection) => connection.id !== id);

      return kept.length === 0 ? rest : {
        ...rest,
        connections: kept
      };
    }),
    before: (tree, { componentId }) => SceneBefore.component(tree, componentId),
    writes: ({ componentId, id }) => [SceneValueRef.connection(componentId, id)],
    target: (tree, { componentId }) => SceneCommandTarget.ownedComponent(tree, componentId),
    invert: (tree, { componentId, id }) => [{
      action: "connection-added",
      componentId,
      connection: ownedCopy(existing(tree.connection(componentId, id), "connection", id)),
      ...withBefore(tree.findNextConnection(componentId, id))
    }],
    label: () => "Disconnect signal"
  }
};
