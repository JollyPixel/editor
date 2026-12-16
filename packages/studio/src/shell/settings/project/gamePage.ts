// Import Third-party Dependencies
import {
  html,
  type TemplateResult
} from "lit";
import type { CatalogClient } from "@jolly-pixel/asset-server/client";
import type {
  GameSection,
  LayersSection,
  LoopSection,
  PhysicsSection,
  VoxelsSection
} from "@jolly-pixel/server";

// Import Internal Dependencies
import "../SettingsColumns.ts";
import "./ProjectGame.ts";
import "./ProjectLayers.ts";
import "./ProjectLoop.ts";
import "./ProjectPhysics.ts";
import "./ProjectVoxels.ts";

export interface GamePageSettings {
  game: GameSection | null;
  physics: PhysicsSection | null;
  loop: LoopSection | null;
  voxels: VoxelsSection | null;
  layers: LayersSection | null;
}

export interface GamePageOptions {
  catalog: CatalogClient | null;
  disabled: boolean;
}

export function renderGamePage(
  settings: GamePageSettings,
  options: GamePageOptions
): TemplateResult {
  return html`
    <studio-settings-columns>
      <studio-project-game
        slot="start"
        .value=${settings.game}
        .catalog=${options.catalog}
        ?disabled=${options.disabled}
      ></studio-project-game>
      <studio-project-physics
        slot="start"
        .value=${settings.physics}
        ?disabled=${options.disabled}
      ></studio-project-physics>
      <studio-project-loop
        slot="end"
        .value=${settings.loop}
        ?disabled=${options.disabled}
      ></studio-project-loop>
      <studio-project-voxels
        slot="end"
        .value=${settings.voxels}
        ?disabled=${options.disabled}
      ></studio-project-voxels>
      <studio-project-layers
        slot="end"
        .value=${settings.layers}
        ?disabled=${options.disabled}
      ></studio-project-layers>
    </studio-settings-columns>
  `;
}
