// Import Third-party Dependencies
import {
  html,
  type TemplateResult
} from "lit";
import type { CatalogClient } from "@jolly-pixel/asset-server/client";
import type {
  GameSection,
  LoopSection,
  PhysicsPackage,
  PhysicsSection
} from "@jolly-pixel/game";
import type { LayersSection } from "@jolly-pixel/server";

// Import Internal Dependencies
import "../SettingsColumns.ts";
import "./ProjectGame.ts";
import "./ProjectLayers.ts";
import "./ProjectLoop.ts";
import "./ProjectPhysics.ts";

export interface GamePageSettings {
  game: GameSection | null;
  physics: PhysicsSection | null;
  loop: LoopSection | null;
  layers: LayersSection | null;
}

export interface GamePageOptions {
  catalog: CatalogClient | null;
  physicsPackages: readonly PhysicsPackage[];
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
        .packages=${options.physicsPackages}
        ?disabled=${options.disabled}
      ></studio-project-physics>
      <studio-project-loop
        slot="end"
        .value=${settings.loop}
        ?disabled=${options.disabled}
      ></studio-project-loop>
      <studio-project-layers
        slot="end"
        set="render"
        .value=${settings.layers}
        ?disabled=${options.disabled}
      ></studio-project-layers>
      <studio-project-layers
        slot="end"
        set="collision"
        .value=${settings.layers}
        ?disabled=${options.disabled}
      ></studio-project-layers>
    </studio-settings-columns>
  `;
}
