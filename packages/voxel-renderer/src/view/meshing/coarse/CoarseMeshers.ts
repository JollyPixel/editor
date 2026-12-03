// Import Internal Dependencies
import type { VoxelMeshBuilder } from "../VoxelMeshBuilder.ts";
import type { MeshableWorld } from "../types.ts";
import { CoarseVoxelWorld } from "./CoarseVoxelWorld.ts";

export interface CoarseMesher {
  world: CoarseVoxelWorld;
  builder: VoxelMeshBuilder;
}

export class CoarseMeshers {
  #world: MeshableWorld;
  #meshBuilder: VoxelMeshBuilder;
  #levels = new Map<number, CoarseMesher>();

  constructor(
    world: MeshableWorld,
    meshBuilder: VoxelMeshBuilder
  ) {
    this.#world = world;
    this.#meshBuilder = meshBuilder;
  }

  prepare(
    level: number
  ): CoarseMesher {
    let mesher = this.#levels.get(level);
    if (mesher === undefined) {
      const world = new CoarseVoxelWorld(this.#world, level);
      mesher = {
        world,
        builder: this.#meshBuilder.coarsen(world)
      };
      this.#levels.set(level, mesher);
    }
    mesher.world.reset();

    return mesher;
  }
}
