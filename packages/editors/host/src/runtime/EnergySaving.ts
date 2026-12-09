// Import Third-party Dependencies
import type { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { BatteryPower } from "./BatteryPower.ts";
import { RUNTIME_PREFERENCES } from "../preferences/hostPreferences.ts";

// CONSTANTS
const kSavingFps = 30;

export type EnergySavingMode = "off" | "battery" | "always";

export interface RenderCap {
  maxFps: number;
}

export class EnergySaving {
  #cap: RenderCap;
  #power: BatteryPower;
  #maxFps: number;
  #mode: EnergySavingMode = "off";
  #unwatchPower: (() => void) | null = null;
  #unwatchPreferences: (() => void) | null = null;

  constructor(
    cap: RenderCap,
    power: BatteryPower = new BatteryPower()
  ) {
    this.#cap = cap;
    this.#power = power;
    this.#maxFps = cap.maxFps;
  }

  get mode(): EnergySavingMode {
    return this.#mode;
  }

  set mode(
    value: EnergySavingMode
  ) {
    this.#mode = value;
    if (value === "battery") {
      this.#unwatchPower ??= this.#power.watch(this.#apply);
    }
    else {
      this.#unwatchPower?.();
      this.#unwatchPower = null;
    }
    this.#apply();
  }

  get active(): boolean {
    return this.#mode === "always" ||
      (this.#mode === "battery" && this.#power.discharging);
  }

  follow(
    preferences: Preferences
  ): void {
    this.#unwatchPreferences?.();
    this.mode = preferences.values(RUNTIME_PREFERENCES).energySaving;
    this.#unwatchPreferences = preferences.watch(
      RUNTIME_PREFERENCES,
      (values) => {
        this.mode = values.energySaving;
      }
    );
  }

  dispose(): void {
    this.#unwatchPreferences?.();
    this.#unwatchPreferences = null;
    this.mode = "off";
    this.#power.dispose();
  }

  readonly #apply = (): void => {
    const maxFps = this.active ?
      Math.min(this.#maxFps, kSavingFps) :
      this.#maxFps;
    if (this.#cap.maxFps !== maxFps) {
      this.#cap.maxFps = maxFps;
    }
  };
}
