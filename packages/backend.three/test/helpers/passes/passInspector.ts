// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  PassInspector,
  type RenderPassFrame
} from "../../../src/runtime/passes/PassInspector.ts";

export function named<TObject extends THREE.Object3D>(
  object: TObject,
  name = ""
): TObject {
  object.name = name;

  return object;
}

export function createTimedBackend() {
  const active = new Set<number>();
  const readbacks: PromiseWithResolvers<{ delta: number; } | null>[] = [];

  return {
    hasTimestamp: true,
    active,
    readbacks,
    beginTimer() {
      active.add(readbacks.length);

      return readbacks.push(Promise.withResolvers()) - 1;
    },
    endTimer(timer: number) {
      active.delete(timer);

      return readbacks[timer].promise;
    }
  };
}

export function createInspector(
  source: object = { backend: {} },
  gpuTime = false
) {
  const frames: RenderPassFrame[] = [];
  let time = 0;
  const inspector = new PassInspector(
    source as THREE.WebGPURenderer,
    (frame) => frames.push(frame),
    {
      gpuTime,
      now: () => time++
    }
  );

  return { frames, inspector };
}

export function createTimedInspector() {
  const backend = createTimedBackend();

  return {
    backend,
    ...createInspector({ backend }, true)
  };
}

export function renderFrame(
  inspector: PassInspector,
  frame = 0
): void {
  inspector.begin();
  inspector.beginRender(`1:f${frame}`, new THREE.Scene(), named(new THREE.Camera(), "Main"));
  inspector.beginRender(`2:f${frame}`, named(new THREE.Scene(), "Shadow"), new THREE.Camera());
  inspector.finishRender();
  inspector.finishRender();
  inspector.finish();
}
