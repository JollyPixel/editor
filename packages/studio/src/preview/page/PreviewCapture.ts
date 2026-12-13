// Import Third-party Dependencies
import type { ThreeRenderer } from "@jolly-pixel/backend.three";
import {
  captureImage,
  fitImageSize
} from "@jolly-pixel/editor.host";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  PreviewFraming,
  boundsCorners
} from "./PreviewFraming.ts";
import type { PreviewView } from "../protocol.ts";

// CONSTANTS
const kFov = 35;
const kYaw = Math.PI / 4;
const kPitch = 0.5;
const kMinAspect = 0.5;
const kMaxAspect = 2;

interface ViewDirection {
  readonly direction: THREE.Vector3;
  readonly up?: THREE.Vector3;
}

const kViews: Readonly<Record<PreviewView, ViewDirection>> = {
  iso: {
    direction: new THREE.Vector3().setFromSphericalCoords(1, (Math.PI / 2) - kPitch, kYaw)
  },
  front: {
    direction: new THREE.Vector3(0, 0, 1)
  },
  back: {
    direction: new THREE.Vector3(0, 0, -1)
  },
  left: {
    direction: new THREE.Vector3(-1, 0, 0)
  },
  right: {
    direction: new THREE.Vector3(1, 0, 0)
  },
  top: {
    direction: new THREE.Vector3(0, 1, 0),
    up: new THREE.Vector3(0, 0, -1)
  }
};

export interface PreviewCaptureOptions {
  renderer: ThreeRenderer;
  scene: THREE.Scene;
}

export class PreviewCapture {
  readonly #renderer: ThreeRenderer;
  readonly #scene: THREE.Scene;
  readonly #camera = new THREE.PerspectiveCamera(kFov, 1, 0.01, 100);

  constructor(
    options: PreviewCaptureOptions
  ) {
    this.#renderer = options.renderer;
    this.#scene = options.scene;
  }

  capture(
    object: THREE.Object3D,
    size: number,
    view: PreviewView
  ): Promise<Uint8Array<ArrayBuffer>> {
    const { direction, up } = kViews[view];
    const framing = new PreviewFraming(boundsCorners(object), direction, up);
    const camera = this.#camera;
    const image = fitImageSize(
      THREE.MathUtils.clamp(framing.aspect(camera.fov), kMinAspect, kMaxAspect),
      size
    );
    camera.aspect = image.width / image.height;
    framing.frame(camera);

    return captureImage(this.#renderer, this.#scene, camera, image);
  }
}
