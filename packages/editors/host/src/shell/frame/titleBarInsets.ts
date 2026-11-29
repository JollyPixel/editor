// Import Third-party Dependencies
import {
  css,
  type CSSResult
} from "lit";

export function titleBarInsets(
  gutter: CSSResult
): CSSResult {
  return css`
    padding-inline:
      max(${gutter}, env(titlebar-area-x, 0px))
      calc(
        ${gutter} + 100vw - env(titlebar-area-x, 0px) -
        env(titlebar-area-width, 100vw)
      );
  `;
}
