// Import Third-party Dependencies
import { svg } from "lit";
import { registerIcon } from "@jolly-pixel/ui";

registerIcon("view-reference", svg`
  <rect
    x="3"
    y="4"
    width="18"
    height="16"
    rx="2.5"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
  />
  <path class="tone-fill" d="M6 17 10.5 10.5 13.5 14 15.5 12 18 17Z" />
  <circle class="tone-fill" cx="15.5" cy="8.5" r="1.75" />
`, { tone: "sky" });
