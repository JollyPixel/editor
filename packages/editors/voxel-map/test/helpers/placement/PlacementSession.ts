// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  VoxelLayer,
  VoxelTemplate
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import type { ActivePlacement } from "../../../src/features/placement/ActivePlacement.ts";
import { CellRegion } from "../../../src/features/placement/CellRegion.ts";
import { MapPlacement } from "../../../src/features/placement/MapPlacement.ts";
import { MAP_HISTORY_SCOPE } from "../../../src/shared/mapHistory.ts";
import {
  createWorldHistory,
  mapSteps
} from "../mapHistory.ts";
import { setupLayers } from "../mapLayers.ts";
import {
  cell,
  createWorld
} from "../voxels.ts";

// CONSTANTS
export const LOWER_CORNER = CellRegion.spanning(cell(0, 0, 0), cell(1, 4, 4));

export class PlacementSession {
  readonly world = createWorld({
    Draft: {
      "0,0,0": 1,
      "1,0,0": 2,
      "2,0,0": 1
    },
    Ground: {}
  });

  readonly map = setupLayers(this.world);
  readonly history = createWorldHistory(this.world);
  readonly concealed: string[] = [];
  readonly changes: Array<ActivePlacement | null> = [];
  readonly template: VoxelTemplate;
  readonly placement: MapPlacement;

  constructor() {
    this.world.placeVoxel("Draft", {
      position: cell(0, 1, 1),
      blockId: 3,
      rotation: 1
    });
    this.map.selection.selectVoxelLayer("Ground");
    const template = this.world.templates.createFromLayer("Draft", { name: "House" });
    assert.ok(template);
    this.template = template;

    this.placement = new MapPlacement({
      ...this.map,
      history: mapSteps(this.history),
      conceal: (layerName) => {
        this.concealed.push(layerName);

        return () => {
          this.concealed.splice(this.concealed.indexOf(layerName), 1);
        };
      }
    });
    this.placement.subscribe("change", (current) => this.changes.push(current));
  }

  get current(): ActivePlacement {
    const { current } = this.placement;
    assert.ok(current);

    return current;
  }

  get undoCount(): number {
    return this.history.state(MAP_HISTORY_SCOPE).undoCount;
  }

  undo(): void {
    this.history.undo(MAP_HISTORY_SCOPE);
  }

  layer(
    name: string
  ): VoxelLayer {
    const layer = this.world.findLayer(name);
    assert.ok(layer);

    return layer;
  }

  placeHouse(
    x = 0,
    y = 0,
    z = 0
  ): boolean {
    const placed = this.placement.placeTemplate(this.template.id, cell(x, y, z));
    this.changes.length = 0;

    return placed;
  }
}
