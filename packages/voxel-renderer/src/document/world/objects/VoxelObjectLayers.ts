// Import Internal Dependencies
import type {
  VoxelObjectJSON,
  VoxelObjectLayerJSON
} from "./types.ts";
import type { VoxelObjectLayerCommand } from "../../commands/types.ts";

export type VoxelObjectLayerDispatch = (
  command: VoxelObjectLayerCommand
) => boolean;

export class VoxelObjectLayers implements Iterable<VoxelObjectLayerJSON> {
  #layers = new Map<string, VoxelObjectLayerJSON>();
  #dispatch: VoxelObjectLayerDispatch;
  #idCounter = 0;

  constructor(
    dispatch: VoxelObjectLayerDispatch
  ) {
    this.#dispatch = dispatch;
  }

  get size(): number {
    return this.#layers.size;
  }

  [Symbol.iterator](): IterableIterator<VoxelObjectLayerJSON> {
    return this.#layers.values();
  }

  toArray(): VoxelObjectLayerJSON[] {
    return [...this.#layers.values()];
  }

  get(
    name: string
  ): VoxelObjectLayerJSON | undefined {
    return this.#layers.get(name);
  }

  findObject(
    layerName: string,
    objectId: string
  ): VoxelObjectJSON | undefined {
    return this.#layers.get(layerName)?.objects.find(
      (object) => object.id === objectId
    );
  }

  add(
    name: string
  ): VoxelObjectLayerJSON {
    this.#dispatch({
      action: "object-layer-added",
      layerName: name,
      metadata: {}
    });

    const layer = this.#layers.get(name);
    if (layer === undefined) {
      throw new Error(`VoxelObjectLayers: the object layer '${name}' was not added.`);
    }

    return layer;
  }

  remove(
    name: string
  ): boolean {
    return this.#dispatch({
      action: "object-layer-removed",
      layerName: name,
      metadata: {}
    });
  }

  update(
    name: string,
    patch: Partial<Pick<VoxelObjectLayerJSON, "visible">>
  ): boolean {
    return this.#dispatch({
      action: "object-layer-updated",
      layerName: name,
      metadata: { patch }
    });
  }

  addObject(
    layerName: string,
    object: VoxelObjectJSON
  ): boolean {
    return this.#dispatch({
      action: "object-added",
      layerName,
      metadata: { object }
    });
  }

  removeObject(
    layerName: string,
    objectId: string
  ): boolean {
    return this.#dispatch({
      action: "object-removed",
      layerName,
      metadata: { objectId }
    });
  }

  moveObject(
    fromLayerName: string,
    objectId: string,
    toLayerName: string
  ): boolean {
    return this.#dispatch({
      action: "object-moved",
      layerName: fromLayerName,
      metadata: {
        objectId,
        toLayerName
      }
    });
  }

  reorderObject(
    layerName: string,
    objectId: string,
    targetId: string,
    where: "before" | "after"
  ): boolean {
    return this.#dispatch({
      action: "object-reordered",
      layerName,
      metadata: {
        objectId,
        targetId,
        where
      }
    });
  }

  updateObject(
    layerName: string,
    objectId: string,
    patch: Partial<VoxelObjectJSON>
  ): boolean {
    return this.#dispatch({
      action: "object-updated",
      layerName,
      metadata: { objectId, patch }
    });
  }

  applyCommand(
    command: VoxelObjectLayerCommand
  ): VoxelObjectLayerCommand | null {
    const changed = this.#change(command);

    return changed ? command : null;
  }

  restore(
    layers: Iterable<VoxelObjectLayerJSON>
  ): void {
    this.#layers.clear();
    for (const layer of layers) {
      this.#layers.set(layer.name, {
        ...layer,
        objects: [...layer.objects]
      });
    }
  }

  clear(): void {
    this.#layers.clear();
  }

  #change(
    command: VoxelObjectLayerCommand
  ): boolean {
    const { layerName } = command;

    const { action } = command;
    switch (action) {
      case "object-layer-added":
        this.#layers.set(layerName, {
          id: this.#nextId(),
          name: layerName,
          visible: true,
          order: this.#layers.size,
          objects: []
        });

        return true;
      case "object-layer-removed":
        return this.#layers.delete(layerName);
      case "object-layer-updated": {
        const layer = this.#layers.get(layerName);
        if (layer && command.metadata.patch.visible !== undefined) {
          layer.visible = command.metadata.patch.visible;
        }

        return layer !== undefined;
      }
      case "object-added": {
        const layer = this.#layers.get(layerName);
        layer?.objects.push(command.metadata.object);

        return layer !== undefined;
      }
      case "object-removed":
        return this.#takeObject(layerName, command.metadata.objectId) !== null;
      case "object-moved": {
        const { objectId, toLayerName } = command.metadata;
        const to = this.#layers.get(toLayerName);
        if (to === undefined || layerName === toLayerName) {
          return false;
        }
        const object = this.#takeObject(layerName, objectId);
        if (object !== null) {
          to.objects.push(object);
        }

        return object !== null;
      }
      case "object-reordered": {
        const { objectId, targetId, where } = command.metadata;
        const objects = this.#layers.get(layerName)?.objects;
        if (!objects || objectId === targetId) {
          return false;
        }

        const from = objects.findIndex((object) => object.id === objectId);
        const target = objects.findIndex((object) => object.id === targetId);
        if (from === -1 || target === -1) {
          return false;
        }

        const insertAt = where === "before" ? target : target + 1;
        const to = from < insertAt ? insertAt - 1 : insertAt;
        if (from === to) {
          return false;
        }

        const [object] = objects.splice(from, 1);
        objects.splice(to, 0, object);

        return true;
      }
      case "object-updated": {
        const object = this.#layers.get(layerName)?.objects.find(
          (candidate) => candidate.id === command.metadata.objectId
        );
        if (object) {
          Object.assign(object, command.metadata.patch);
        }

        return object !== undefined;
      }
      default: {
        const unhandled: never = action;
        throw new Error(
          `VoxelObjectLayers: unhandled action '${unhandled}'.`
        );
      }
    }
  }

  #takeObject(
    layerName: string,
    objectId: string
  ): VoxelObjectJSON | null {
    const objects = this.#layers.get(layerName)?.objects ?? [];
    const index = objects.findIndex((object) => object.id === objectId);

    return index === -1 ? null : objects.splice(index, 1)[0];
  }

  #nextId(): string {
    const ids = new Set(
      Array.from(this.#layers.values(), (layer) => layer.id)
    );

    let id: string;
    do {
      id = `obj_layer_${this.#idCounter++}`;
    } while (ids.has(id));

    return id;
  }
}
