// Import Internal Dependencies
import {
  type Actor,
  ActorComponent,
  SignalEvent
} from "../../../src/actor/index.ts";
import type {
  ComponentAnchor,
  ComponentDefinition,
  JSONObject
} from "../../../src/systems/scene/file/index.ts";

export class MarkersComponent extends ActorComponent {
  readonly markers = new Map<string, ComponentAnchor>();
  readonly changed = new SignalEvent();

  constructor(
    actor: Actor
  ) {
    super({ actor, typeName: "Markers" });
  }

  place(
    key: string,
    x: number,
    rotationY = 0
  ): void {
    this.markers.set(key, {
      key,
      label: key,
      kind: "marker",
      pose: {
        position: { x, y: 0, z: 0 },
        rotation: { x: 0, y: rotationY, z: 0 }
      }
    });
    this.changed.emit();
  }

  remove(
    key: string
  ): void {
    this.markers.delete(key);
    this.changed.emit();
  }
}

export const MARKERS_DEFINITION: ComponentDefinition<JSONObject, MarkersComponent> = {
  type: "Markers",
  parse: (data) => data,
  create: (actor, data) => {
    const markers = actor.addComponentAndGet(MarkersComponent);
    for (const [key, x] of Object.entries(data)) {
      markers.place(key, Number(x));
    }

    return markers;
  },
  anchors: ({ markers, changed }) => {
    return {
      list: () => markers.values(),
      subscribe: (listener) => changed.connect(listener).disconnect
    };
  }
};
