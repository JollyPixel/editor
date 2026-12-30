// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { Emitter } from "@openally/emitt";
import { type Actor, ActorComponent } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { CameraComponent } from "../Camera.ts";
import { OrbitFlyKeys } from "./OrbitFlyKeys.ts";
import { OrbitFlyInput } from "./OrbitFlyInput.ts";
import {
  FlyRig,
  type CameraPose,
  type FlyRigSettings,
  type TouchpadSwipeMode
} from "./FlyRig.ts";
import {
  frameBounds,
  type CameraFramingOptions
} from "./cameraFraming.ts";

export interface OrbitFlyControlsOptions extends FlyRigSettings {
  /**
   * The keys held to fly and look around.
   * @default OrbitFlyKeys.default
   */
  keys?: OrbitFlyKeys;
}

export type OrbitFlyControlsEvents = {
  orbit: (orbiting: boolean) => void;
};

export class OrbitFlyControls extends ActorComponent {
  enabled = true;

  #rig: FlyRig;
  #input: OrbitFlyInput;
  #events = new Emitter<OrbitFlyControlsEvents>();
  #orbiting: boolean;

  constructor(
    actor: Actor,
    options: OrbitFlyControlsOptions = {}
  ) {
    super({
      actor,
      typeName: "OrbitFlyControls"
    });

    this.#rig = new FlyRig({
      ...options,
      sceneProvider: () => this.actor.world.sceneManager.graph.scene
    });
    this.#input = new OrbitFlyInput(options.keys ?? OrbitFlyKeys.default);
    this.#orbiting = this.#rig.isOrbiting;

    this.addTeardown(() => this.#rig.dispose());
    this.addTeardown(() => this.#events.removeAllListeners());
    this.addTeardown(
      this.actor.world.keepAlive(() => this.enabled && this.moving)
    );
    this.#writeBody();
  }

  get camera(): CameraComponent<any> {
    const camera = this.actor.findComponent(CameraComponent);
    if (camera === null) {
      throw new Error(
        `OrbitFlyControls needs a CameraComponent on actor "${this.actor.name}".`
      );
    }

    return camera;
  }

  get moveSpeed(): number {
    return this.#rig.moveSpeed;
  }

  set moveSpeed(
    speed: number
  ) {
    this.#rig.moveSpeed = speed;
  }

  get worldScale(): number {
    return this.#rig.worldScale;
  }

  set worldScale(
    scale: number
  ) {
    this.#rig.worldScale = scale;
    this.#writeBody();
    this.actor.world.invalidate();
  }

  get mouseSensitivity(): number {
    return this.#rig.mouseSensitivity;
  }

  set mouseSensitivity(
    sensitivity: number
  ) {
    this.#rig.mouseSensitivity = sensitivity;
  }

  get touchpadLookSensitivity(): number {
    return this.#rig.touchpadLookSensitivity;
  }

  set touchpadLookSensitivity(
    sensitivity: number
  ) {
    this.#rig.touchpadLookSensitivity = sensitivity;
  }

  get touchpadSwipe(): TouchpadSwipeMode {
    return this.#rig.touchpadSwipe;
  }

  set touchpadSwipe(
    mode: TouchpadSwipeMode
  ) {
    this.#rig.touchpadSwipe = mode;
  }

  get invertY(): boolean {
    return this.#rig.invertY;
  }

  set invertY(
    invertY: boolean
  ) {
    this.#rig.invertY = invertY;
  }

  get keys(): OrbitFlyKeys {
    return this.#input.keys;
  }

  set keys(
    keys: OrbitFlyKeys
  ) {
    this.#input.keys = keys;
  }

  get moving(): boolean {
    return this.#rig.moving;
  }

  get isOrbiting(): boolean {
    return this.#rig.isOrbiting;
  }

  get orbitPivot(): THREE.Vector3Like | null {
    return this.#rig.orbitPivot;
  }

  subscribe<E extends keyof OrbitFlyControlsEvents>(
    event: E,
    listener: OrbitFlyControlsEvents[E]
  ): () => void {
    return this.#events.subscribe(event, listener);
  }

  teleport(
    pose: CameraPose
  ): void {
    this.#rig.teleport(pose);
    this.#writeBody();
    this.actor.world.invalidate();
    this.#syncOrbit();
  }

  enterOrbitFocus(
    point?: THREE.Vector3Like
  ): void {
    if (this.#rig.enterOrbitFocus(point)) {
      this.#writeBody();
      this.actor.world.invalidate();
      this.#syncOrbit();
    }
  }

  exitOrbitFocus(): void {
    this.#rig.exitOrbitFocus();
    this.actor.world.invalidate();
    this.#syncOrbit();
  }

  frame(
    bounds: THREE.Box3,
    options: Partial<CameraFramingOptions> = {}
  ): void {
    this.exitOrbitFocus();
    this.teleport(frameBounds(bounds, {
      forward: new THREE.Vector3().copy(this.actor.transform.global.forward),
      fov: this.camera.settings.fov,
      ...options
    }));
  }

  update() {
    const { input, time } = this.actor.world;

    if (!this.enabled) {
      this.#input.suspend(input);
      this.#rig.halt();

      return;
    }

    this.#rig.step(this.#input.read(input), time.unscaledDelta);
    this.#writeBody();
    this.#syncOrbit();
  }

  #syncOrbit(): void {
    const orbiting = this.#rig.isOrbiting;
    if (orbiting !== this.#orbiting) {
      this.#orbiting = orbiting;
      this.#events.emit("orbit", orbiting);
    }
  }

  #writeBody(): void {
    const { position, orientation } = this.#rig.body;

    this.actor.transform.local.orientation = orientation;
    this.actor.transform.local.position = position;
  }
}
