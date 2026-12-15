// Import Third-party Dependencies
import { svg } from "lit";
import { registerIcon } from "@jolly-pixel/ui";

registerIcon("version-save", svg`
  <path
    class="tone-ink"
    fill="currentColor"
    fill-rule="evenodd"
    d="M5 3h11l5 5v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM7.5 5v4h8V5ZM7 13v6h10v-6Z"
  />
`, { tone: "sky" });

registerIcon("delete", svg`
  <path
    class="tone-ink"
    fill="currentColor"
    fill-rule="evenodd"
    d="M9 2.5h6v2h5V7H4V4.5h5ZM5.5 8.5h13L17.4 21H6.6ZM9.5 11v7.5h1.8V11ZM12.7 11v7.5h1.8V11Z"
  />
`, { tone: "coral" });

registerIcon("help", svg`
  <path
    class="tone-ink"
    fill="currentColor"
    d="M12 3c-3.3 0-5.8 2.1-5.8 5.2h3.2c0-1.4 1.1-2.3 2.6-2.3s2.6.8 2.6 2.1c0 1-.6 1.6-1.8 2.3-1.6 1-2.4 2-2.4 4v.7h3.1v-.5c0-1 .4-1.5 1.7-2.3 1.7-1.1 2.6-2.3 2.6-4.3C17.8 4.9 15.3 3 12 3ZM10.4 17.3h3.3V21h-3.3Z"
  />
`, { tone: "sky" });

registerIcon("history", svg`
  <circle
    cx="12"
    cy="12"
    r="8.5"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
  />
  <path
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    d="M12 7.5V12l3 2"
  />
`);

registerIcon("offline", svg`
  <path
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linejoin="round"
    d="M7 18.5h10.5a3.5 3.5 0 0 0 .4-7A5.5 5.5 0 0 0 7.4 9.6 4.5 4.5 0 0 0 7 18.5Z"
  />
  <path
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    d="M4 4l16 16"
  />
`);

registerIcon("view-only", svg`
  <path
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"
  />
  <circle cx="12" cy="12" r="3" fill="currentColor" />
`);

registerIcon("asset-export", svg`
  <path
    class="tone-ink"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"
  />
`, { tone: "sky" });

registerIcon("asset-import", svg`
  <path
    class="tone-ink"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    d="M12 4v11M7.5 10.5 12 15l4.5-4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"
  />
`, { tone: "teal" });

registerIcon("asset-rename", svg`
  <path
    class="tone-ink"
    fill="currentColor"
    d="M15.5 3.5a2.1 2.1 0 0 1 3 0l2 2a2.1 2.1 0 0 1 0 3L9 20l-5.5 1.5L5 16Z"
  />
`, { tone: "amber" });

registerIcon("profiler", svg`
  <path
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    d="M3 13h4l2.5-6 4 11 2.5-5H21"
  />
`, { tone: "sky" });

registerIcon("profiler-passes", svg`
  <path
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    d="M12 3 3 8l9 5 9-5ZM3 12.5l9 5 9-5M3 17l9 5 9-5"
  />
`, { tone: "sky" });

registerIcon("profiler-timeline", svg`
  <path
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    d="M4 6h9M8 12h12M4 18h6"
  />
`, { tone: "sky" });

registerIcon("view-snap", svg`
  <g transform="rotate(-45 12 12)">
    <path
      class="tone-fill"
      d="M5 4h4v4H5zM15 4h4v4h-4z"
    />
    <path
      d="M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0ZM5 8h4M15 8h4"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </g>
`, { tone: "amber" });
