// Import Third-party Dependencies
import {
  css,
  html,
  type TemplateResult
} from "lit";

export const projectTileStyles = css`
  .tile {
    display: grid;
    flex: none;
    place-items: center;
    color: white;
    font-weight: 600;
  }
`;

export function projectTile(
  slug: string
): TemplateResult {
  return html`
    <span
      class="tile"
      style="background: ${projectColor(slug)}"
      aria-hidden="true"
    >${slug.charAt(0).toUpperCase()}</span>
  `;
}

export function projectColor(
  slug: string
): string {
  let hue = 0;
  for (const char of slug) {
    hue = ((hue * 31) + char.charCodeAt(0)) % 360;
  }

  return `oklch(52% 0.13 ${hue})`;
}
