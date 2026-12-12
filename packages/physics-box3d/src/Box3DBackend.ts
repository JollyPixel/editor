// Import Third-party Dependencies
import {
  DEFAULT_GRAVITY,
  type PhysicsBackend,
  type PhysicsWorldOptions
} from "@jolly-pixel/physics";
import Box3D, { type Box3DModule } from "box3d.js/inline";

// Import Internal Dependencies
import { Box3DWorld } from "./Box3DWorld.ts";
import { toVec3 } from "./vectors.ts";

export class Box3DBackend implements PhysicsBackend {
  static #module: Promise<Box3DModule> | null = null;

  static async load(): Promise<Box3DBackend> {
    Box3DBackend.#module ??= Box3D();

    return new Box3DBackend(await Box3DBackend.#module);
  }

  readonly name = "box3d";
  readonly module: Box3DModule;

  constructor(
    module: Box3DModule
  ) {
    this.module = module;
  }

  createWorld(
    options: PhysicsWorldOptions = {}
  ): Box3DWorld {
    const { gravity = DEFAULT_GRAVITY } = options;
    const definition = this.module.b3DefaultWorldDef();
    definition.gravity = toVec3(gravity);

    return new Box3DWorld(
      this.module,
      this.module.b3CreateWorld(definition)
    );
  }
}
