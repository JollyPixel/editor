// Import Third-party Dependencies
import {
  EDITOR_LENS,
  followCameraPreferences
} from "@jolly-pixel/editor.host/viewport";
import type { Preferences } from "@jolly-pixel/preferences";
import * as THREE from "three";
import {
  type Systems
} from "@jolly-pixel/ecs";
import {
  bindOrbitFocus,
  CameraComponent,
  type CameraPose,
  OrbitFlyControls
} from "@jolly-pixel/backend.three";
import { clientToNdc } from "@jolly-pixel/three";
import type { LogQueue } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { PointerCapture } from "../../state/PointerCapture.ts";
import {
  nearestLayerBounds,
  type BoundedLayer
} from "./layerBounds.ts";
import { ViewRay } from "./ViewRay.ts";
import { CameraPostProcessing } from "./CameraPostProcessing.ts";

// CONSTANTS
const kPivotMaxDistance = 32;
const kPivotFallbackDistance = 24;
const kDefaultSamples = 4;
const kPivotMessage = "Camera switched to pivot";
const kFreeFlyMessage = "Camera switched to free fly";
const kRight = new THREE.Vector3();
const kSpawnFraming = {
  forward: new THREE.Vector3(0, -0.6, -1).normalize(),
  minDistance: 16,
  maxDistance: 64
} as const;

export type HorizontalAxis = "x" | "z";

export interface EditorCameraOptions {
  world: Systems.World;
  pointer: Pick<PointerCapture, "subscribe">;
  log: Pick<LogQueue, "push">;
  samples?: number;
  preferences: Preferences;
}

export class EditorCamera {
  #world: Systems.World;
  #controls: OrbitFlyControls;
  #viewRay: ViewRay;
  #postProcessing: CameraPostProcessing;
  #disposables: Array<() => void>;
  #pointer = new THREE.Vector2();
  #spawnPending = true;

  constructor(
    options: EditorCameraOptions
  ) {
    const {
      world,
      pointer,
      log,
      samples = kDefaultSamples,
      preferences
    } = options;
    this.#world = world;
    this.#postProcessing = new CameraPostProcessing({ samples });

    const controls = world
      .createActor("camera")
      .addComponent(CameraComponent, {
        ...EDITOR_LENS,
        postProcessing: this.#postProcessing.select(false)
      })
      .addComponentAndGet(OrbitFlyControls, {
        focusMode: "lock"
      });
    controls.frame(new THREE.Box3(), kSpawnFraming);
    this.#controls = controls;
    this.#viewRay = new ViewRay({
      camera: this.camera
    });

    this.#disposables = [
      followCameraPreferences(controls, preferences),
      bindOrbitFocus(controls, world.input.keyboard),
      controls.subscribe("orbit", (orbiting) => {
        log.push(orbiting ? kPivotMessage : kFreeFlyMessage);
      }),
      pointer.subscribe("change", (captured) => {
        controls.enabled = !captured;
      })
    ];
  }

  get camera(): THREE.PerspectiveCamera {
    return this.#controls.camera.projection.requirePerspective();
  }

  get glow(): boolean {
    return this.#controls.camera.postProcessing === this.#postProcessing.glow;
  }

  set glow(
    enabled: boolean
  ) {
    this.#controls.camera.postProcessing = this.#postProcessing.select(
      enabled
    );
  }

  pivotAt(
    solid: THREE.Object3D | null,
    pointer: THREE.Vector2
  ): void {
    this.#controls.enterOrbitFocus(
      this.#viewRay.pivotPoint(solid, {
        pointer,
        maxDistance: kPivotMaxDistance,
        fallbackDistance: kPivotFallbackDistance
      })
    );
  }

  exitFocus(): void {
    this.#controls.exitOrbitFocus();
  }

  pose(): CameraPose {
    return {
      position: this.camera.getWorldPosition(new THREE.Vector3()),
      quaternion: this.camera.getWorldQuaternion(new THREE.Quaternion())
    };
  }

  teleport(
    pose: CameraPose
  ): void {
    this.#controls.teleport(pose);
  }

  requestSpawn(): void {
    this.#spawnPending = true;
  }

  spawn(
    layers: Iterable<BoundedLayer>
  ): void {
    if (!this.#spawnPending) {
      return;
    }

    this.#spawnPending = false;
    this.frame(nearestLayerBounds(layers));
  }

  frame(
    bounds: THREE.Box3 | null
  ): void {
    this.#controls.frame(bounds ?? new THREE.Box3(), kSpawnFraming);
  }

  rightAxis(): HorizontalAxis {
    kRight.setFromMatrixColumn(this.camera.matrixWorld, 0);

    return Math.abs(kRight.x) >= Math.abs(kRight.z) ? "x" : "z";
  }

  focusPoint(
    solid: THREE.Object3D | null
  ): THREE.Vector3Like {
    return this.#viewRay.focusPoint(solid);
  }

  aimPoint(
    solid: THREE.Object3D | null
  ): THREE.Vector3Like {
    const { mouse } = this.#world.input;

    return mouse.hovering ?
      this.#viewRay.focusPoint(solid, {
        pointer: mouse.viewportPositionTo(this.#pointer)
      }) :
      this.#viewRay.focusPoint(solid);
  }

  pointAt(
    solid: THREE.Object3D | null,
    clientX: number,
    clientY: number
  ): THREE.Vector3Like | null {
    const { canvas } = this.#world.renderer;
    if (document.elementFromPoint(clientX, clientY) !== canvas) {
      return null;
    }

    const pointer = clientToNdc(canvas, clientX, clientY);

    return pointer === null ?
      null :
      this.#viewRay.focusPoint(solid, { pointer });
  }

  dispose(): void {
    for (const dispose of this.#disposables.splice(0)) {
      dispose();
    }
  }
}
