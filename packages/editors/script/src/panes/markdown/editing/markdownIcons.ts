// Import Third-party Dependencies
import {
  svg,
  type SVGTemplateResult
} from "lit";
import {
  registerIcon,
  type IconName
} from "@jolly-pixel/ui";

registerStroked("markdown-bold", svg`
  <path d="M7 4.5h5.5a3.75 3.75 0 0 1 0 7.5H7zM7 12h6.5a3.75 3.75 0 0 1 0 7.5H7z" />
`);
registerStroked("markdown-italic", svg`<path d="M10.5 4.5H17M7 19.5h6.5M14 4.5l-4 15" />`);
registerStroked("markdown-strike", svg`
  <path d="M4 12h16" />
  <path d="M16.5 7.6c-.6-1.9-2.3-3.1-4.6-3.1-2.6 0-4.4 1.3-4.4 3.3 0 .7.2 1.3.6 1.8" />
  <path d="M7.2 16.2c.6 2 2.5 3.3 5 3.3 2.7 0 4.6-1.4 4.6-3.5" />
`);
registerStroked("markdown-code", svg`<path d="M8 6.5 2.8 12 8 17.5M16 6.5l5.2 5.5-5.2 5.5" />`);
registerStroked("markdown-link", svg`
  <path d="M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7l-1.2 1.2" />
  <path d="M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.2-1.2" />
`);
registerStroked("markdown-bullet-list", svg`
  <path d="M11 7h9M11 17h9" />
  <circle cx="5" cy="7" r="1.4" fill="currentColor" />
  <circle cx="5" cy="17" r="1.4" fill="currentColor" />
`);
registerStroked("markdown-ordered-list", svg`
  <path d="M12 7h8M12 17h8" />
  <path
    d="M4 5.2 6 4v6M3.8 15.4c.2-.9.9-1.4 1.8-1.4 1 0 1.8.6 1.8 1.6 0 1.5-3.4 2.4-3.4 4.4h3.6"
    stroke-width="2"
  />
`);
registerStroked("markdown-quote", svg`
  <path d="M5 5v14" stroke-width="3" />
  <path d="M11 8h9M11 16h6" />
`);

function registerStroked(
  name: IconName,
  glyph: SVGTemplateResult
): void {
  registerIcon(name, svg`
    <g
      fill="none"
      stroke="currentColor"
      stroke-width="2.25"
      stroke-linecap="round"
      stroke-linejoin="round"
    >${glyph}</g>
  `);
}
