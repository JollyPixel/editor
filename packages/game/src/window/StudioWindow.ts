// Import Internal Dependencies
import type { PlayMessage } from "./protocol.ts";

export interface StudioWindow {
  postMessage(
    message: PlayMessage,
    targetOrigin: string
  ): void;
}
