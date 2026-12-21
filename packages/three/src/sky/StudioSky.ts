// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  float,
  mix,
  normalize,
  positionLocal,
  smoothstep,
  uniform
} from "three/tsl";

// Import Internal Dependencies
import type { SkyBackdrop } from "./SkyBackdrop.ts";

// CONSTANTS
const kPalettes: Record<SkyBackdrop, StudioPalette> = {
  dark: {
    horizon: "#393b3f",
    zenith: "#1c1d20",
    ground: "#252629"
  },
  light: {
    horizon: "#f1f4f7",
    zenith: "#a7bfdb",
    ground: "#dce1e7"
  }
};

interface StudioPalette {
  horizon: string;
  zenith: string;
  ground: string;
}

export class StudioSky {
  readonly node: THREE.Node;

  #backdrop: SkyBackdrop;
  #horizon = uniform(new THREE.Color());
  #zenith = uniform(new THREE.Color());
  #ground = uniform(new THREE.Color());

  constructor(
    backdrop: SkyBackdrop
  ) {
    this.#backdrop = backdrop;
    this.#paint();

    const up = normalize(positionLocal).y;
    const sky = mix(
      this.#horizon,
      this.#zenith,
      smoothstep(float(0), float(0.75), up)
    );

    this.node = mix(
      sky,
      this.#ground,
      smoothstep(float(0), float(-0.2), up)
    );
  }

  get backdrop(): SkyBackdrop {
    return this.#backdrop;
  }

  set backdrop(
    backdrop: SkyBackdrop
  ) {
    this.#backdrop = backdrop;
    this.#paint();
  }

  #paint(): void {
    const { horizon, zenith, ground } = kPalettes[this.#backdrop];
    this.#horizon.value.set(horizon);
    this.#zenith.value.set(zenith);
    this.#ground.value.set(ground);
  }
}
