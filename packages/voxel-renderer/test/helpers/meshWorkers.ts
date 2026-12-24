// Import Node.js Dependencies
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import { runMeshWorker } from "../../src/view/workers/runMeshWorker.ts";
import type {
  MeshWorkerPort,
  MeshWorkerRequest
} from "../../src/view/workers/protocol.ts";
import type { VoxelView } from "../../src/view/VoxelView.ts";
import {
  FACE_TEMPLATE_LAYOUT,
  type PulledChunkGeometry
} from "../../src/view/meshing/index.ts";
import { chunkMeshes } from "./view.ts";
import {
  pulledFaces,
  type PulledFace
} from "./pulledFaces.ts";

export interface InProcessWorkers {
  createWorker: () => MeshWorkerPort;
  requests: MeshWorkerRequest[];
  crash: () => void;
}

export function inProcessWorkers(): InProcessWorkers {
  const requests: MeshWorkerRequest[] = [];
  const crashListeners: Array<(event: Event) => void> = [];

  return {
    requests,
    crash() {
      for (const listener of crashListeners) {
        listener(new Event("error"));
      }
    },
    createWorker() {
      const { port1, port2 } = new MessageChannel();
      runMeshWorker(port2);
      port1.start();
      port2.start();

      return {
        postMessage(message, options) {
          requests.push(message);
          port1.postMessage(message, options);
        },
        addEventListener(type: "message" | "error", listener: never) {
          if (type === "error") {
            crashListeners.push(listener);
          }
          else {
            port1.addEventListener(type, listener);
          }
        },
        terminate() {
          port1.close();
          port2.close();
        }
      };
    }
  };
}

export async function meshInWorkers(
  view: VoxelView
): Promise<void> {
  const state = { idle: false };
  void view.whenIdle().then(() => {
    state.idle = true;
  });

  for (let turn = 0; turn < 1_000; turn++) {
    view.tick(0);
    await setImmediate();
    if (state.idle) {
      return;
    }
  }

  throw new Error("mesh workers never settled");
}

export function meshSnapshot(
  view: VoxelView
): Map<string, PulledFace[]> {
  const layers = view.document.world.layers();

  return new Map(chunkMeshes(view).map((mesh) => {
    const key = layers.reduce(
      (name, layer) => name.replace(layer.id, layer.name),
      mesh.name
    );
    const faces = pulledFaces(mesh.geometry as PulledChunkGeometry);
    for (const { template } of faces) {
      template[FACE_TEMPLATE_LAYOUT.region * 4] = 0;
    }

    return [key, faces];
  }));
}
