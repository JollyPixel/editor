// Import Third-party Dependencies
import * as THREE from "three";
import type {
  SceneActorPlacement,
  SceneActorView,
  SceneTransformJSON,
  SceneTreeReader,
  Vector3JSON
} from "@jolly-pixel/asset.scene/client";
import { Systems } from "@jolly-pixel/ecs";
import { roundTo } from "@jolly-pixel/utils";

// CONSTANTS
const kDecimals = 6;
const kUnitScale = {
  x: 1,
  y: 1,
  z: 1
};

type TransformTree = Pick<SceneTreeReader, "actor" | "ancestorIds">;
type AnchorPoses = Pick<Systems.SceneAnchorsReader, "findAnchor">;

export interface PlacedActors extends AnchorPoses {
  lineage(id: string | null): Iterable<SceneActorView>;
}

export function* lineage(
  tree: TransformTree,
  id: string | null
): IterableIterator<SceneActorView> {
  if (id === null) {
    return;
  }

  for (const actorId of [id, ...tree.ancestorIds(id)]) {
    const actor = tree.actor(actorId);
    if (actor !== undefined) {
      yield actor;
    }
  }
}

export function rebaseTransform(
  tree: TransformTree,
  anchors: AnchorPoses,
  id: string,
  placement: SceneActorPlacement
): SceneTransformJSON {
  const pose = {
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    scale: new THREE.Vector3()
  };
  parentMatrix(lineage(tree, placement.parentId), anchors, placement)
    .invert()
    .multiply(worldMatrix(lineage(tree, id), anchors))
    .decompose(pose.position, pose.quaternion, pose.scale);

  return decomposePose(pose);
}

export function decomposePose(
  pose: Systems.SceneTransformPose
): SceneTransformJSON {
  const { position, rotation, scale } = Systems.readSceneTransform(pose);

  return {
    position: roundedVector(position),
    rotation: roundedVector(rotation),
    scale: roundedVector(scale)
  };
}

export function pointFrame(
  actors: PlacedActors,
  actor: SceneActorPlacement,
  { x, y, z }: Vector3JSON
): THREE.Matrix4 {
  return parentMatrix(actors.lineage(actor.parentId), actors, actor)
    .multiply(new THREE.Matrix4().makeTranslation(x, y, z));
}

function parentMatrix(
  parents: Iterable<SceneActorView>,
  anchors: AnchorPoses,
  placement: SceneActorPlacement
): THREE.Matrix4 {
  return worldMatrix(parents, anchors).multiply(placementMatrix(anchors, placement));
}

function worldMatrix(
  actors: Iterable<SceneActorView>,
  anchors: AnchorPoses
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  for (const actor of actors) {
    Systems.composeSceneTransform(actor.transform, local.elements);
    matrix
      .premultiply(local)
      .premultiply(placementMatrix(anchors, actor));
  }

  return matrix;
}

function placementMatrix(
  anchors: AnchorPoses,
  placement: SceneActorPlacement
): THREE.Matrix4 {
  const { parentId, anchor } = placement;
  const pose = parentId === null || anchor === undefined ?
    undefined :
    anchors.findAnchor(parentId, anchor)?.pose;

  const matrix = new THREE.Matrix4();
  if (pose !== undefined) {
    Systems.composeSceneTransform({ ...pose, scale: kUnitScale }, matrix.elements);
  }

  return matrix;
}

export function roundedVector(
  vector: Vector3JSON
): Vector3JSON {
  return {
    x: roundTo(vector.x, kDecimals),
    y: roundTo(vector.y, kDecimals),
    z: roundTo(vector.z, kDecimals)
  };
}
