// Import Internal Dependencies
import type { Actor } from "../../../src/actor/index.ts";
import { OpenComponent } from "./openComponent.ts";

export type ProbeHook = "awake" | "start" | "fixedUpdate" | "update";

export interface ProbeOptions {
  log?: string[];
  label?: string;
  on?: Partial<Record<ProbeHook, () => void>>;
}

export class Probe extends OpenComponent {
  readonly log: string[];
  readonly on: Partial<Record<ProbeHook, () => void>>;
  #label: string;

  constructor(
    actor: Actor,
    options: ProbeOptions = {}
  ) {
    super(actor, { typeName: "Probe" });
    this.log = options.log ?? [];
    this.on = { ...options.on };
    this.#label = options.label ?? actor.name;
  }

  awake() {
    this.#record("awake");
  }

  start() {
    this.#record("start");
  }

  fixedUpdate() {
    this.#record("fixedUpdate");
  }

  update() {
    this.#record("update");
  }

  #record(
    hook: ProbeHook
  ): void {
    this.log.push(`${this.#label}.${hook}`);
    this.on[hook]?.();
  }
}
