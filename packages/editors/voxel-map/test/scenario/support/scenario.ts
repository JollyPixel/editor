// Import Third-party Dependencies
import {
  Scenario,
  type ScenarioOptions
} from "@jolly-pixel/e2e/scenario";

// Import Internal Dependencies
import { MapArchive } from "./MapArchive.ts";
import type { CameraPose } from "./viewport.ts";
import { VoxelMapPage } from "./voxelMap.ts";

export interface MapScenarioOptions<TExpected> extends Pick<
  ScenarioOptions<VoxelMapPage, TExpected>,
  "id" | "title" | "chapters"
> {
  camera: CameraPose;
  describe(map: MapArchive): TExpected;
}

export function defineMapScenario<TExpected>(
  { camera, describe, ...options }: MapScenarioOptions<TExpected>
): void {
  new Scenario<VoxelMapPage, TExpected>({
    ...options,
    open: async(page) => {
      const map = new VoxelMapPage(page);
      await map.openOffline();

      return map;
    },
    ready: (map) => map.viewport.pinCamera(camera),
    describe: (archive) => describe(new MapArchive(archive))
  }).register();
}
