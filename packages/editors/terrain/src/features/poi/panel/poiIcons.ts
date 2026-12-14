// Import Third-party Dependencies
import { svg } from "lit";
import { registerIcon } from "@jolly-pixel/ui";

registerIcon("poi", svg`
  <path
    class="tone-fill"
    d="M3 20l6-11 4 6 2-3 6 8Z"
  />
  <path
    class="tone-ink"
    d="M3 20l6-11 4 6 2-3 6 8ZM15 4v5M15 4l4 1.5-4 1.5"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
`, { tone: "amber" });
