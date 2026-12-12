// Import Third-party Dependencies
import { css } from "lit";

// Import Internal Dependencies
import { kFallback } from "../../theme/styles/fallbacks.ts";
import {
  focusRing,
  truncate,
  visuallyHidden
} from "../../theme/styles/mixins.ts";

export const paneGroupStyles = css`
  :host {
    display: flex;
    box-sizing: border-box;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    border-radius: var(--jolly-radius-md, 6px);
    background: var(--jolly-surface, ${kFallback.controlBg});
    color: var(--jolly-text, ${kFallback.text});
    font-family: var(--jolly-font-family, ui-monospace, monospace);
    font-size: var(--jolly-font-size, 11px);
    pointer-events: auto;
  }

  .strip {
    display: flex;
    flex: 0 0 auto;
    align-items: stretch;
    min-height: calc(
      var(--jolly-row-height, 20px) + (2 * var(--jolly-space-1, 4px))
    );
    overflow: hidden;
    background: var(
      --jolly-pane-header-bg,
      ${kFallback.paneHeaderBg}
    );
    color: var(--jolly-text-on-fill, white);
    user-select: none;
  }

  .tabs {
    display: flex;
    flex: 1 1 0;
    align-items: stretch;
    gap: 1px;
    min-width: 0;
    overflow: hidden;
  }

  .actions {
    --jolly-text: var(--jolly-text-on-fill, white);
    --jolly-control-bg: rgb(255 255 255 / 14%);
    --jolly-control-bg-hover: rgb(255 255 255 / 24%);
    --jolly-control-bg-active: rgb(255 255 255 / 30%);
    --jolly-control-bg-focus: rgb(255 255 255 / 24%);
    --jolly-button-pressed-bg: rgb(255 255 255 / 30%);
    --jolly-button-pressed-bg-hover: rgb(255 255 255 / 36%);

    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--jolly-space-1, 4px);
    font-variant-numeric: var(--jolly-font-numeric, tabular-nums);
  }

  .actions.filled {
    padding-inline: var(--jolly-space-1, 4px);
  }

  .tab {
    position: relative;
    display: inline-flex;
    flex: 0 1 auto;
    align-items: center;
    justify-content: center;
    gap: var(--jolly-space-1, 4px);
    min-width: 0;
    padding: 0 var(--jolly-space-2, 8px);
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: 600;
    letter-spacing: 0.08em;
    opacity: 0.7;
    cursor: pointer;
    touch-action: none;
  }

  .tab jolly-icon {
    --jolly-icon-size: 14px;
  }

  .label {
    min-width: 0;

    ${truncate}
  }

  .tab[data-icon-only] {
    flex-shrink: 0;
  }

  .tab[data-icon-only] .label {
    ${visuallyHidden}
  }

  .tab:hover {
    --jolly-icon-tone-strength: var(--jolly-icon-tone-engaged, 100%);

    background: rgb(255 255 255 / 10%);
    opacity: 1;
  }

  .tab[aria-selected="true"] {
    --jolly-icon-tone-strength: 0%;

    background: rgb(255 255 255 / 18%);
    opacity: 1;
  }

  .tab[aria-selected="true"]::after {
    position: absolute;
    inset-inline: 0;
    inset-block-end: 0;
    height: 2px;
    background: currentcolor;
    content: "";
  }

  .strip.toned .tab[aria-selected="true"]::after {
    background: light-dark(
      color-mix(in oklab, var(--jolly-pane-header-bg) 70%, black),
      var(--jolly-pane-tone-on-fill)
    );
  }

  .tab:disabled {
    background: transparent;
    opacity: 0.35;
    cursor: not-allowed;
  }

  .tab[data-grabbed] {
    background: rgb(255 255 255 / 30%);
  }

  .tab[data-dragging]:not([data-lifted]) {
    opacity: 0.4;
  }

  .tabs > .tab[data-lifted] {
    z-index: 1;
    background-color: var(--jolly-pane-header-bg, ${kFallback.paneHeaderBg});
    background-image: linear-gradient(rgb(255 255 255 / 18%) 0 0);
    opacity: 1;
  }

  .tab:focus-visible {
    ${focusRing}
    outline-offset: -2px;
  }

  .panels {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  ::slotted(jolly-pane) {
    flex: 1 1 auto;
    min-height: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }
`;
