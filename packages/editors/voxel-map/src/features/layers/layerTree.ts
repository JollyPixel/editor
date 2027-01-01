// Import Third-party Dependencies
import type { VoxelWorld } from "@jolly-pixel/voxel.renderer";
import {
  formatCount,
  type PeerMarks,
  type TreeNode
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  ObjectLayerRef,
  ObjectRef,
  VoxelLayerRef,
  type LayerRef
} from "../../state/index.ts";
import { EditorMap } from "../../map/EditorMap.ts";
import type { LayerVisibilityStore } from "./LayerVisibilityStore.ts";
import { MapObject } from "./objects/MapObject.ts";
import type { MapLayers } from "./MapLayers.ts";

export function collectLayerSelections(
  world: VoxelWorld
): LayerRef[] {
  return [
    ...EditorMap.layers(world).map((layer) => new VoxelLayerRef(layer.name)),
    ...world.objectLayers.toArray().flatMap((layer): LayerRef[] => [
      new ObjectLayerRef(layer.name),
      ...layer.objects.map((object) => new ObjectRef(layer.name, object.id))
    ])
  ];
}

export function layerTreeNodes(
  world: VoxelWorld,
  visibility: Pick<LayerVisibilityStore, "resolve">,
  layers: Pick<MapLayers, "canEdit">
): TreeNode<LayerRef>[] {
  const lockable = layers.canEdit("object");

  return [
    ...EditorMap.layers(world).map((layer): TreeNode<LayerRef> => {
      const ref = new VoxelLayerRef(layer.name);
      const id = ref.key;

      return {
        id,
        label: layer.name,
        icon: "voxel-layer",
        detail: formatCount(layer.voxelCount, "voxel"),
        visible: visibility.resolve(id, layer.visible),
        data: ref
      };
    }),
    ...world.objectLayers.toArray().map((layer): TreeNode<LayerRef> => {
      const ref = new ObjectLayerRef(layer.name);
      const id = ref.key;

      return {
        id,
        label: layer.name,
        icon: "object-layer",
        visible: visibility.resolve(id, layer.visible),
        data: ref,
        children: layer.objects.map((object): TreeNode<LayerRef> => {
          const objectRef = new ObjectRef(layer.name, object.id);
          const objectId = objectRef.key;

          return {
            id: objectId,
            label: object.name,
            icon: "object-area",
            iconColor: new MapObject(object).color,
            visible: visibility.resolve(objectId, object.visible),
            locked: lockable ? object.locked ?? false : undefined,
            renamable: true,
            data: objectRef
          };
        })
      };
    })
  ];
}

export function withLayerBadges(
  nodes: readonly TreeNode<LayerRef>[],
  marks: PeerMarks<string>
): TreeNode<LayerRef>[] {
  return nodes.map((node) => {
    const badges = node.data === undefined ?
      [] :
      marks.badges(node.data.key);
    const children = node.children === undefined
      ? undefined
      : withLayerBadges(node.children, marks);

    return {
      ...node,
      ...badges.length > 0 ? { badges } : {},
      ...children === undefined ? {} : { children }
    };
  });
}
