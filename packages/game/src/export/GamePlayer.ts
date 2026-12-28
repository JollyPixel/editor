// Import Internal Dependencies
import type { PlayerBundle } from "./PlayerBundle.ts";

export interface PlayerPageSource {
  html(): Promise<string>;
}

export interface GamePlayer {
  bundle(): Promise<PlayerBundle>;
}
