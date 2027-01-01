// Import Third-party Dependencies
import * as THREE from "three";
import {
  ActorComponent,
  Systems,
  type Actor
} from "@jolly-pixel/ecs";
import {
  AnchorGizmo,
  pickPoint
} from "@jolly-pixel/three";

// Import Internal Dependencies
import type { SceneBinding } from "../../../scene/SceneBinding.ts";
import {
  actorAnchor,
  actorAnchorKey,
  type ActorAnchor
} from "../../../state/AnchorPicks.ts";
import type { SelectionStore } from "../../../state/SelectionStore.ts";

// CONSTANTS
const kPickRadius = 0.25;
const kUnitScale = {
  x: 1,
  y: 1,
  z: 1
};
const kOwnerWorld = new THREE.Matrix4();
const kAnchorLocal = new THREE.Matrix4();

export interface AnchorMarkersOptions {
  overlays?: THREE.Object3D;
  live: Pick<
    SceneBinding,
    "actor" | "actorEntry" | "anchors" | "findAnchor" | "subscribe"
  >;
  selection: Pick<SelectionStore, "ids" | "subscribe">;
}

interface ShownAnchor {
  picked: ActorAnchor;
  anchor: Systems.ComponentAnchor;
  hanging: boolean;
}

interface DrawnAnchor extends ShownAnchor {
  gizmo: AnchorGizmo;
}

export class AnchorMarkers extends ActorComponent {
  #options: AnchorMarkersOptions;
  #scene: THREE.Object3D;
  #drawn: DrawnAnchor[] = [];

  #sync = (): void => {
    this.#clear();
    for (const shown of this.#wanted()) {
      const gizmo = new AnchorGizmo();
      gizmo.selected = shown.hanging;
      const drawn = {
        ...shown,
        gizmo
      };
      this.#drawn.push(drawn);
      this.#scene.add(gizmo);
      this.#place(drawn);
    }
    this.actor.world.invalidate();
  };

  constructor(
    actor: Actor,
    options: AnchorMarkersOptions
  ) {
    super({
      actor,
      typeName: "AnchorMarkers"
    });
    this.#options = options;
    this.#scene = options.overlays ?? actor.world.sceneManager.graph.scene;

    const { live, selection } = options;
    const subscriptions = [
      selection.subscribe("change", this.#sync),
      live.subscribe("anchorsChange", this.#sync),
      live.subscribe("actorsChange", this.#sync)
    ];
    this.addTeardown(() => {
      for (const unsubscribe of subscriptions) {
        unsubscribe();
      }
      this.#clear();
    });
    this.#sync();
  }

  update(): void {
    for (const drawn of this.#drawn) {
      this.#place(drawn);
    }
  }

  pick(
    ray: THREE.Ray
  ): ActorAnchor | null {
    const shown = this.#drawn.filter(({ gizmo }) => gizmo.visible);
    const index = pickPoint(
      ray,
      shown.map(({ gizmo }) => gizmo.position),
      kPickRadius
    );

    return index === null ? null : shown[index].picked;
  }

  #place(
    drawn: DrawnAnchor
  ): void {
    const owner = this.#options.live.actor(drawn.picked.ownerId);
    drawn.gizmo.visible = owner?.transform.visibleInHierarchy ?? false;
    if (owner !== null) {
      Systems.composeSceneTransform(
        {
          ...drawn.anchor.pose,
          scale: kUnitScale
        },
        kAnchorLocal.elements
      );
      drawn.gizmo.update(
        kOwnerWorld
          .fromArray(owner.transform.global.matrix)
          .multiply(kAnchorLocal)
      );
    }
  }

  #wanted(): IterableIterator<ShownAnchor> {
    const { live, selection } = this.#options;
    const wanted = new Map<string, ShownAnchor>();
    function show(
      ownerId: string,
      component: string,
      anchor: Systems.ComponentAnchor,
      hanging: boolean
    ): void {
      const picked = actorAnchor(ownerId, { component, key: anchor.key });
      const key = actorAnchorKey(picked);
      if (hanging || !wanted.has(key)) {
        wanted.set(key, {
          picked,
          anchor,
          hanging
        });
      }
    }

    for (const id of selection.ids) {
      for (const { component, anchor } of live.anchors(id)) {
        show(id, component, anchor, false);
      }

      const file = live.actorEntry(id);
      if (file?.anchor === undefined || file.parentId === null) {
        continue;
      }
      const anchor = live.findAnchor(file.parentId, file.anchor);
      if (anchor !== null) {
        show(file.parentId, file.anchor.component, anchor, true);
      }
    }

    return wanted.values();
  }

  #clear(): void {
    for (const { gizmo } of this.#drawn) {
      this.#scene.remove(gizmo);
      gizmo.dispose();
    }
    this.#drawn = [];
  }
}
