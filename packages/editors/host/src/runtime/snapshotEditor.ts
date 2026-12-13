// Import Third-party Dependencies
import type {
  Runtime,
  ThreeRenderComponent
} from "@jolly-pixel/backend.three";
import { withTimeout } from "@jolly-pixel/utils";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  captureImage,
  fitImageSize
} from "./captureImage.ts";
import type { SnapshotRequest } from "../shell/protocol.ts";

export async function snapshotEditor(
  runtime: Runtime,
  request: SnapshotRequest
): Promise<Uint8Array<ArrayBuffer>> {
  if (!runtime.loop.running) {
    throw new Error("This editor is not on screen: show its tab in the studio.");
  }

  return withTimeout(
    snapshot(runtime, request.size),
    request.timeoutMs,
    "This editor stopped rendering before its snapshot ended: keep its tab on screen."
  );
}

export function editorCamera(
  components: Iterable<ThreeRenderComponent>
): THREE.Camera | null {
  const all = [...components];
  const fullView = all.filter((component) => component.viewport === null);
  const candidates = fullView.length > 0 ? fullView : all;
  let found: ThreeRenderComponent | null = null;
  for (const component of candidates) {
    if (found === null || component.depth < found.depth) {
      found = component;
    }
  }

  return found?.threeCamera ?? null;
}

async function snapshot(
  runtime: Runtime,
  edge: number
): Promise<Uint8Array<ArrayBuffer>> {
  await runtime.nextFrame();
  const camera = editorCamera(runtime.renderer.renderComponents);
  if (camera === null) {
    throw new Error("This editor shows no camera.");
  }

  const view = camera.clone();
  camera.updateWorldMatrix(true, false);
  camera.matrixWorld.decompose(view.position, view.quaternion, view.scale);
  view.updateMatrixWorld(true);
  const size = fitImageSize(cameraAspect(view), edge);
  if (view instanceof THREE.PerspectiveCamera) {
    view.aspect = size.width / size.height;
    view.updateProjectionMatrix();
  }

  return captureImage(
    runtime.renderer,
    runtime.world.sceneManager.graph.scene,
    view,
    size
  );
}

function cameraAspect(
  camera: THREE.Camera
): number {
  if (camera instanceof THREE.PerspectiveCamera) {
    return camera.aspect;
  }
  if (camera instanceof THREE.OrthographicCamera) {
    return (camera.right - camera.left) / (camera.top - camera.bottom);
  }

  return 1;
}
