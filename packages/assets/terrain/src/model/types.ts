// Import Third-party Dependencies
import type { Infer } from "@jolly-pixel/network";

// Import Internal Dependencies
import type { terrainCommandSchema } from "./TerrainCommand.schema.ts";

export type TerrainCommand = Infer<typeof terrainCommandSchema>;
export type TerrainCommandAction = TerrainCommand["action"];
export type TerrainCommandFor<TAction extends TerrainCommandAction> = Extract<
  TerrainCommand,
  { action: TAction; }
>;
