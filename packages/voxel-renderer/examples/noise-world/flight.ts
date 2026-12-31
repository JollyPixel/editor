// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  Actor,
  ActorComponent
} from "@jolly-pixel/ecs";
import type { OrbitFlyControls } from "@jolly-pixel/backend.three";

// CONSTANTS
const kSpeed = 60;
const kAltitude = 110;
const kLookSweep = 1.1;
const kLookRate = 0.9;
const kPitch = -0.3;
const kPitchSweep = 0.15;
const kPitchRate = 0.37;

export interface OrbitFlightOptions {
  flyControls: OrbitFlyControls;
  center: THREE.Vector3Like;
  radius: number;
}

export class OrbitFlight extends ActorComponent {
  #flyControls: OrbitFlyControls;
  #center: THREE.Vector3Like;
  #radius: number;
  #elapsed = 0;
  #flying = false;
  #position = new THREE.Vector3();
  #euler = new THREE.Euler(0, 0, 0, "YXZ");
  #quaternion = new THREE.Quaternion();

  constructor(
    actor: Actor<any>,
    options: OrbitFlightOptions
  ) {
    super({
      actor,
      typeName: "OrbitFlight"
    });

    this.#flyControls = options.flyControls;
    this.#center = options.center;
    this.#radius = options.radius;
  }

  get flying(): boolean {
    return this.#flying;
  }

  set flying(
    value: boolean
  ) {
    this.#flying = value;
    this.#elapsed = 0;
    this.#flyControls.enabled = !value;
  }

  update(): void {
    if (!this.#flying) {
      return;
    }

    this.#elapsed += this.actor.world.time.unscaledDelta;
    const t = this.#elapsed;
    const angle = t * kSpeed / this.#radius;
    this.#position.set(
      this.#center.x + (Math.cos(angle) * this.#radius),
      kAltitude,
      this.#center.z + (Math.sin(angle) * this.#radius)
    );
    this.#euler.set(
      kPitch + (Math.sin(t * kPitchRate) * kPitchSweep),
      Math.PI - angle + (Math.sin(t * kLookRate) * kLookSweep),
      0
    );
    this.#quaternion.setFromEuler(this.#euler);
    this.#flyControls.teleport({
      position: this.#position,
      quaternion: this.#quaternion
    });
  }
}
