// Import Third-party Dependencies
import * as THREE from "three";
import {
  DragPlacement,
  type DragPlacementPlane,
  type DragPlacementSnap
} from "@jolly-pixel/three";
import type {
  SceneDocument,
  SceneTransformPatch
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type { ViewportFlyControls } from "./ViewportFlyControls.ts";
import type { ActorWrites } from "../../editing/ActorWrites.ts";
import type { SceneBinding } from "../../scene/SceneBinding.ts";
import { roundedVector } from "../../scene/sceneTransform.ts";
import type { DraftChannel } from "../../state/DraftTrack.ts";
import type { SelectionStore } from "../../state/SelectionStore.ts";
import {
  actorRaycaster,
  castActor
} from "./actorHit.ts";
import { DraftGesture } from "./DraftGesture.ts";
import {
  actorSnap,
  type ActorSnapSource
} from "./transform/gizmoSnap.ts";

// CONSTANTS
const kDown = new THREE.Vector3(0, -1, 0);
const kGroundHeight = 0;
const kNoSnap: DragPlacementSnap = {};
const kTarget = new THREE.Vector3();
const kEye = new THREE.Vector3();

export interface ActorMoveModifiers {
  rest: boolean;
  free: boolean;
}

export interface ActorMoverOptions extends ActorSnapSource {
  flyControls: Pick<ViewportFlyControls, "camera" | "enabled">;
  document: Pick<SceneDocument, "on" | "off">;
  draft: DraftChannel<SceneTransformPatch>;
  scene: THREE.Object3D;
  binding: Pick<
    SceneBinding,
    "actor" | "actorEntry" | "findActorId" | "worldBounds"
  >;
  selection: Pick<SelectionStore, "primary" | "blur">;
  writes: Pick<ActorWrites, "canTransformInViewport">;
}

interface MoveSession {
  object: THREE.Object3D;
  plane: DragPlacementPlane;
  placement: DragPlacement;
  snap: DragPlacementSnap;
  last: THREE.Vector3;
}

export class ActorMover {
  #options: ActorMoverOptions;
  #gesture: DraftGesture<SceneTransformPatch>;
  #session: MoveSession | null = null;
  #raycaster = actorRaycaster();

  cancel = (): void => {
    this.#session = null;
    this.#gesture.cancel();
  };

  constructor(
    options: ActorMoverOptions
  ) {
    this.#options = options;
    this.#gesture = new DraftGesture({
      flyControls: options.flyControls,
      document: options.document,
      channel: options.draft,
      onInterrupt: this.cancel
    });
  }

  get dragging(): boolean {
    return this.#session !== null;
  }

  begin(
    aimed: THREE.Raycaster,
    plane: DragPlacementPlane
  ): boolean {
    const { selection, scene, binding, flyControls } = this.#options;
    const id = selection.primary;
    if (id === null || this.#session !== null || !this.#movable(id)) {
      return false;
    }

    const hit = castActor(aimed, scene, binding);
    const actor = hit?.id === id ? binding.actor(id) : null;
    if (hit === null || actor === null) {
      return false;
    }

    const object = actor.node.object3D;
    const position = object.getWorldPosition(new THREE.Vector3());
    this.#session = {
      object,
      plane,
      placement: new DragPlacement({
        plane,
        grab: hit.point,
        eye: flyControls.camera.threeCamera.getWorldPosition(kEye),
        footprint: {
          position,
          bounds: binding.worldBounds([id])
        }
      }),
      snap: actorSnap(this.#options, id),
      last: position.clone()
    };
    selection.blur();
    this.#gesture.begin(id);

    return true;
  }

  move(
    aimed: THREE.Raycaster,
    modifiers: ActorMoveModifiers
  ): void {
    const session = this.#session;
    if (session === null) {
      return;
    }

    const { scene, binding } = this.#options;
    const { placement, object } = session;
    const surface = modifiers.rest && session.plane === "ground" ?
      castActor(aimed, scene, binding, object)?.point ?? null :
      null;
    const snap = modifiers.free ? kNoSnap : session.snap;
    if (
      placement.follow(aimed.ray, surface, snap, kTarget) &&
      !kTarget.equals(session.last)
    ) {
      session.last.copy(kTarget);
      this.#gesture.edit(positionPatch(object, kTarget));
    }
  }

  end(): void {
    this.#session = null;
    this.#gesture.end();
  }

  dropToGround(): boolean {
    const { selection, binding, scene, draft } = this.#options;
    const id = selection.primary;
    const actor = id === null ? null : binding.actor(id);
    if (
      id === null ||
      actor === null ||
      this.#session !== null ||
      !this.#movable(id)
    ) {
      return false;
    }

    const object = actor.node.object3D;
    const bounds = binding.worldBounds([id]);
    const center = bounds.getCenter(new THREE.Vector3());
    this.#raycaster.set(center, kDown);
    const floor = castActor(this.#raycaster, scene, binding, object)?.point.y ??
      (center.y >= kGroundHeight ? kGroundHeight : null);
    if (floor === null) {
      return false;
    }

    const position = object.getWorldPosition(new THREE.Vector3());
    position.y += floor - bounds.min.y;
    selection.blur();
    draft.commit(id, positionPatch(object, position));

    return true;
  }

  dispose(): void {
    this.cancel();
    this.#gesture.dispose();
  }

  #movable(
    id: string
  ): boolean {
    return this.#options.writes.canTransformInViewport(id);
  }
}

function positionPatch(
  object: THREE.Object3D,
  worldPosition: THREE.Vector3
): SceneTransformPatch {
  const position = worldPosition.clone();
  if (object.parent !== null) {
    object.parent.updateWorldMatrix(true, false);
    object.parent.worldToLocal(position);
  }

  return {
    position: roundedVector(position)
  };
}
