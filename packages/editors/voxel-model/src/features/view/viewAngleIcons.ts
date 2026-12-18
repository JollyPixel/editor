// Import Third-party Dependencies
import { svg } from "lit";
import { registerIcon } from "@jolly-pixel/ui";

// CONSTANTS
const kCubeFaces = {
  front: "M4 8h12v12H4Z",
  back: "M8 4h12v12H8Z",
  left: "M4 8l4-4v12l-4 4Z",
  right: "M16 8l4-4v12l-4 4Z",
  top: "M4 8l4-4h12l-4 4Z",
  bottom: "M4 20l4-4h12l-4 4Z"
};

function registerCubeIcon(
  name: string,
  faces: readonly string[]
): void {
  registerIcon(name, svg`
    ${faces.map((face) => svg`<path class="tone-fill" d=${face} />`)}
    <path
      d="M8 4v12h12M8 16l-4 4"
      fill="none"
      stroke="currentColor"
      stroke-width="1.25"
      stroke-dasharray="1.5 2"
      opacity="0.6"
    />
    <path
      d="M4 8h12v12H4ZM4 8l4-4h12l-4 4M20 4v12l-4 4"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linejoin="round"
    />
  `, { tone: "sky" });
}

registerIcon("view-angle", svg`
  <rect
    class="tone-fill"
    x="2"
    y="7"
    width="13"
    height="10"
    rx="2"
    stroke="currentColor"
    stroke-width="1.75"
  />
  <path
    d="M15 11l6-3.5v9L15 13"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linejoin="round"
  />
`, { tone: "sky" });

registerCubeIcon("view-angle-front", [kCubeFaces.front]);
registerCubeIcon("view-angle-back", [kCubeFaces.back]);
registerCubeIcon("view-angle-left", [kCubeFaces.left]);
registerCubeIcon("view-angle-right", [kCubeFaces.right]);
registerCubeIcon("view-angle-top", [kCubeFaces.top]);
registerCubeIcon("view-angle-bottom", [kCubeFaces.bottom]);
registerCubeIcon("view-angle-three-quarter", [
  kCubeFaces.front,
  kCubeFaces.right,
  kCubeFaces.top
]);
