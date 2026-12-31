// Import Third-party Dependencies
import { defineCapabilities } from "@jolly-pixel/network/client";

// Import Internal Dependencies
import type { SceneCommandAction } from "../model/types.ts";

// CONSTANTS
export const SCENE_CAPABILITIES = defineCapabilities<SceneCommandAction>()([
  {
    name: "hierarchy",
    label: "Hierarchy",
    events: [
      "node-added",
      "node-removed",
      "node-moved",
      "node-renamed",
      "node-visibility",
      "actor-layers-changed",
      "template-exported",
      "node-render-changed",
      "node-lock-changed"
    ]
  },
  {
    name: "transforms",
    label: "Transforms",
    events: [
      "actor-transformed"
    ]
  },
  {
    name: "components",
    label: "Components",
    events: [
      "component-added",
      "component-removed",
      "component-moved",
      "component-changed",
      "component-assets-changed",
      "component-bindings-changed"
    ]
  },
  {
    name: "signals",
    label: "Signals",
    events: [
      "connection-added",
      "connection-changed",
      "connection-removed"
    ]
  },
  {
    name: "instances",
    label: "Prefab instances",
    events: [
      "actor-overridden",
      "component-overridden"
    ]
  },
  {
    name: "environment",
    label: "Environment",
    events: [
      "environment-changed"
    ]
  }
]);
