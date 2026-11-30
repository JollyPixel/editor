// Import Third-party Dependencies
import { svg } from "lit";
import { registerIcon } from "@jolly-pixel/ui";

export type PaletteIconName = "ramp";

registerIcon("ramp", svg`
    <rect x="2.5" y="6" width="6" height="12" rx="1" fill="currentColor" fill-opacity="0.25" />
    <rect x="9" y="6" width="6" height="12" rx="1" fill="currentColor" fill-opacity="0.6" />
    <rect class="tone-ink" x="15.5" y="6" width="6" height="12" rx="1" fill="currentColor" />
  `, { tone: "violet" });
