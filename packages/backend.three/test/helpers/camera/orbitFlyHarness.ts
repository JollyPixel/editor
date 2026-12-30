// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  OrbitFlyControls,
  type OrbitFlyControlsOptions
} from "../../../src/components/camera/orbit-fly/OrbitFlyControls.ts";
import { createTestWorld } from "../scene/testWorld.ts";

interface CameraWorldFields {
  time: { unscaledDelta: number; };
  input: {
    keyboard: object;
    mouse: { scrollSource: "wheel" | "touchpad" | null; };
  };
}

export class CameraHarness {
  readonly #held = new Set<string>();
  readonly #pressed = new Set<string>();
  readonly #buttons = new Set<string>();
  readonly #delta = new THREE.Vector2();
  readonly #scroll = new THREE.Vector2();
  readonly #start: THREE.Vector3;
  readonly world: ReturnType<typeof createTestWorld<CameraWorldFields>> = createTestWorld({
    time: { unscaledDelta: 1 / 60 },
    input: {
      keyboard: {
        isDown: (code: string) => this.#held.has(code),
        wasDownLastUpdate: (code: string) => this.#held.has(code),
        wasJustPressed: (code: string) => this.#pressed.has(code),
        wasJustReleased: () => false
      },
      mouse: {
        isDown: (button: string) => this.#buttons.has(button),
        isMoving: () => this.#delta.lengthSq() > 0,
        viewportDelta: () => this.#delta.clone(),
        scrollTo: (out: THREE.Vector2Like) => Object.assign(out, { x: this.#scroll.x, y: this.#scroll.y }),
        scrollSource: null
      }
    }
  });
  readonly actor = this.world.createActor("camera");
  readonly controls: OrbitFlyControls;

  constructor(
    options: OrbitFlyControlsOptions = {}
  ) {
    this.controls = new OrbitFlyControls(this.actor, {
      position: { x: 0, y: 0, z: 0 },
      ...options
    });
    this.#start = this.position.clone();
  }

  static locked(
    options: OrbitFlyControlsOptions = {},
    pivot: THREE.Vector3Like = { x: 0, y: 0, z: -10 }
  ): CameraHarness {
    const harness = new CameraHarness({ focusMode: "lock", ...options });
    harness.controls.enterOrbitFocus(pivot);

    return harness;
  }

  get position(): THREE.Vector3 {
    return this.actor.node.object3D.position;
  }

  get orientation(): THREE.Quaternion {
    return this.actor.node.object3D.quaternion;
  }

  get offset(): THREE.Vector3 {
    return this.position.clone().sub(this.#start);
  }

  get pivot(): THREE.Vector3 {
    return new THREE.Vector3().copy(this.controls.orbitPivot ?? { x: NaN, y: NaN, z: NaN });
  }

  get pivotDistance(): number {
    return this.position.distanceTo(this.pivot);
  }

  get markers(): THREE.Object3D[] {
    return this.world.sceneManager.graph.scene.children
      .filter((child) => child !== this.actor.node.object3D);
  }

  get keepsAlive(): boolean {
    return [...this.world.keepAlives].some((predicate) => predicate());
  }

  angleTo(
    point: THREE.Vector3Like
  ): number {
    return new THREE.Vector3(0, 0, -1)
      .applyQuaternion(this.orientation)
      .angleTo(new THREE.Vector3().copy(point).sub(this.position));
  }

  advance(
    frames = 1,
    deltaTime = 1 / 60
  ): void {
    this.world.time.unscaledDelta = deltaTime;
    for (let index = 0; index < frames; index++) {
      this.controls.update();
      this.#pressed.clear();
    }
  }

  hold(
    codes: string[],
    frames = 10
  ): void {
    this.#held.clear();
    codes.forEach((code) => this.#held.add(code));
    this.advance(frames);
  }

  press(
    code: string,
    frames = 60
  ): void {
    this.#pressed.add(code);
    this.advance(frames);
  }

  drag(
    button: "middle" | "left"
  ): void {
    this.#buttons.add(button);
    this.#delta.set(80, 0);
    this.advance(5);
    this.#buttons.clear();
    this.#delta.set(0, 0);
  }

  scroll(
    amount: number,
    settle = 0
  ): void {
    this.#scrollBy("wheel", 0, amount);
    this.advance(settle);
  }

  swipe(
    x: number,
    y: number,
    frames = 1
  ): void {
    this.#scrollBy("touchpad", x, y, frames);
  }

  #scrollBy(
    source: "wheel" | "touchpad",
    x: number,
    y: number,
    frames = 1
  ): void {
    const { mouse } = this.world.input;
    this.#scroll.set(x, y);
    mouse.scrollSource = source;
    this.advance(frames);
    this.#scroll.set(0, 0);
    mouse.scrollSource = null;
  }
}
