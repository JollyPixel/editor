// Import Third-party Dependencies
import { svg } from "lit";
import { registerIcon } from "@jolly-pixel/ui";

registerIcon("material-palette", svg`
  <path
    class="tone-fill"
    d="M4 4h7v7H4ZM13 13h7v7h-7Z"
  />
  <path
    class="tone-ink"
    d="M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linejoin="round"
  />
`, { tone: "lime" });
