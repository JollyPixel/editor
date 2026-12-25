// Import Third-party Dependencies
import {
  VoxelLayerVisibility,
  type VoxelLayer
} from "@jolly-pixel/voxel.renderer";
import type { CameraPose } from "@jolly-pixel/backend.three";
import {
  PeerMarks,
  type LogContent
} from "@jolly-pixel/ui";
import type { Box3 } from "three";

// Import Internal Dependencies
import { LayerVisibilityStore } from "../../src/features/layers/LayerVisibilityStore.ts";
import { LocalLayerVisibility } from "../../src/features/layers/LocalLayerVisibility.ts";
import { MapHistory } from "../../src/features/placement/MapHistory.ts";
import {
  TemplateEditing,
  type TemplateEditCamera
} from "../../src/features/templates/editing/TemplateEditing.ts";
import { TemplateDraftId } from "../../src/map/TemplateDraftId.ts";
import { PresenceStore } from "../../src/state/index.ts";
import { mapAccess } from "./mapAccess.ts";
import { createWorldHistory } from "./mapHistory.ts";
import { setupLayers } from "./mapLayers.ts";
import {
  cell,
  createWorld
} from "./voxels.ts";

// CONSTANTS
export const MAP_POSE: CameraPose = {
  position: cell(4, 8, 12),
  quaternion: { x: 0, y: 0, z: 0, w: 1 }
};

class RecordingCamera implements TemplateEditCamera {
  framed: Array<Box3 | null> = [];
  teleported: CameraPose[] = [];
  focusExits = 0;

  pose = () => MAP_POSE;
  teleport = (pose: CameraPose) => void this.teleported.push(pose);
  frame = (bounds: Box3 | null) => void this.framed.push(bounds);
  exitFocus = () => void this.focusExits++;
}

export function peerMark(
  clientId: string,
  key: string
) {
  return [
    {
      clientId,
      displayName: clientId,
      color: "#ff0000"
    },
    key
  ] as const;
}

export function setupTemplateEditing(
  access = mapAccess()
) {
  const world = createWorld({ Ground: { "0,0,0": 1, "1,0,0": 2 } });
  world.templates.createFromLayer("Ground", {
    id: "house",
    name: "House"
  });
  const {
    selection,
    editContext: context,
    editorMap
  } = setupLayers(world, access);
  const view = new VoxelLayerVisibility();
  const visibility = new LocalLayerVisibility({
    world,
    layers: view,
    editorMap,
    visibility: new LayerVisibilityStore()
  });
  const voxels = createWorldHistory(world);
  const placement = {
    cancel: () => false,
    cancelLift: () => false
  };
  const camera = new RecordingCamera();
  const presence = new PresenceStore();
  const logged: LogContent[] = [];
  const editing = new TemplateEditing({
    world,
    context,
    selection,
    editorMap,
    access,
    isolate: (layerName) => visibility.isolate(layerName),
    camera,
    history: voxels,
    placement,
    presence,
    log: {
      push: (content) => `${logged.push(content)}`
    },
    confirm: () => Promise.resolve(true)
  });

  function findDraft(): VoxelLayer | undefined {
    return world.findLayerById(new TemplateDraftId("house").layerId);
  }

  return {
    world,
    context,
    selection,
    history: new MapHistory({
      history: voxels,
      placement,
      access,
      context
    }),
    camera,
    presence,
    logged,
    editing,
    findDraft,
    template: () => world.templates.get("house"),
    paint: (x: number) => world.placeVoxel(findDraft()?.name ?? "", {
      position: cell(x, 0, 0),
      blockId: 3
    }),
    visibleLayers: () => world.layers()
      .filter((layer) => view.isVisible(layer))
      .map((layer) => layer.name),
    selectAs: (clientId: string, key: string) => {
      presence.layerSelections = new PeerMarks([peerMark(clientId, key)]);
    }
  };
}
