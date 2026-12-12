// Import Third-party Dependencies
import { css } from "lit";

// Import Internal Dependencies
import { kFallback } from "../../theme/styles/fallbacks.ts";
import {
  contentScrollbar,
  focusRing,
  headerTexture,
  truncate,
  visuallyHidden
} from "../../theme/styles/mixins.ts";

export const paneStyles = css`
  :host {
    display: flex;
    box-sizing: border-box;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    border: 0;
    border-radius: var(--jolly-radius-md, 6px);
    background: var(--jolly-surface, ${kFallback.controlBg});
    color: var(--jolly-text, ${kFallback.text});
    font-family: var(--jolly-font-family, ui-monospace, monospace);
    font-size: var(--jolly-font-size, 11px);
    pointer-events: auto;
  }

  @media not (forced-colors: active) {
    :host([toned]) {
      --jolly-pane-header-bg: var(--jolly-area-fill);
      --jolly-accent-fill: var(--jolly-area-fill);
      --jolly-accent-fill-hover: color-mix(
        in oklab,
        var(--jolly-area-fill) 88%,
        white
      );
      --jolly-accent-fill-focus: color-mix(
        in oklab,
        var(--jolly-area-fill) 76%,
        white
      );
      --jolly-accent-text: var(--jolly-area-tone);
      --jolly-focus-ring: var(--jolly-area-tone);
      --jolly-tab-selected-bg: color-mix(
        in oklab,
        var(--jolly-area-fill) 14%,
        transparent
      );
      --jolly-tab-selected-bg-hover: color-mix(
        in oklab,
        var(--jolly-area-fill) 20%,
        transparent
      );
      --jolly-folder-header-bg: color-mix(
        in oklab,
        var(--jolly-area-fill) 16%,
        transparent
      );
      --jolly-folder-header-bg-hover: color-mix(
        in oklab,
        var(--jolly-area-fill) 24%,
        transparent
      );
      --jolly-folder-action-bg: color-mix(
        in oklab,
        var(--jolly-area-fill) 30%,
        var(--jolly-surface-raised)
      );
      --jolly-folder-action-bg-hover: color-mix(
        in oklab,
        var(--jolly-area-fill) 44%,
        var(--jolly-surface-raised)
      );
      --jolly-folder-action-bg-focus: color-mix(
        in oklab,
        var(--jolly-area-fill) 54%,
        var(--jolly-surface-raised)
      );
      --jolly-folder-action-bg-active: color-mix(
        in oklab,
        var(--jolly-area-fill) 60%,
        var(--jolly-surface-raised)
      );
      --jolly-separator-label: var(--jolly-area-tone);
      --jolly-separator-rule: color-mix(
        in oklab,
        var(--jolly-area-tone) 28%,
        transparent
      );
    }
  }

  .header {
    position: relative;
    display: flex;
    align-items: center;
    flex: 0 0 auto;
    gap: var(--jolly-space-2, 8px);
    min-height: var(--jolly-row-height, 20px);
    overflow: hidden;
    padding: var(--jolly-space-1, 4px) var(--jolly-space-2, 8px);
    border: 0;
    background: var(
      --jolly-pane-header-bg,
      ${kFallback.paneHeaderBg}
    );
    color: var(--jolly-text-on-fill, white);
    user-select: none;
  }

  .header::before {
    ${headerTexture}
  }

  .icon {
    position: relative;
    z-index: 1;

    --jolly-icon-size: 14px;
    --jolly-icon-tone-strength: var(--jolly-icon-tone-engaged, 100%);
  }

  :host([toned]) .icon {
    --jolly-icon-tone-strength: 0%;
  }

  .title {
    position: relative;
    z-index: 1;
    flex: 1 1 auto;
    font-weight: 600;
    letter-spacing: 0.08em;

    ${truncate}
  }

  :host([movable]) .header {
    cursor: move;
    touch-action: none;
  }

  :host([dragging]) {
    opacity: 0.4;
  }

  :host([inactive]) {
    display: none;
  }

  :host([collapsed]:not([grouped])) .content {
    display: none;
  }

  .actions {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: var(--jolly-space-1, 4px);
    font-variant-numeric: var(--jolly-font-numeric, tabular-nums);
  }

  .fold,
  .grip {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 auto;
    width: 16px;
    height: 16px;
    padding: 0;
    border: 0;
    border-radius: var(--jolly-radius-sm, 3px);
    background: none;
    color: inherit;
    opacity: 0.75;
  }

  .fold:hover,
  .grip:hover {
    background: rgb(255 255 255 / 15%);
    opacity: 1;
  }

  .fold:focus-visible,
  .grip:focus-visible {
    ${focusRing}
    outline-offset: 1px;
  }

  .grip {
    cursor: grab;
    touch-action: none;
  }

  .grip[aria-pressed="true"] {
    background: rgb(255 255 255 / 25%);
    opacity: 1;
  }

  .search {
    position: relative;
    z-index: 1;
    margin-inline-start: auto;

    --jolly-search-bg: rgb(0 0 0 / 22%);
    --jolly-search-bg-hover: rgb(0 0 0 / 28%);
    --jolly-search-bg-focus: rgb(0 0 0 / 34%);
    --jolly-search-trigger-bg-hover: rgb(255 255 255 / 15%);
    --jolly-text: var(--jolly-text-on-fill, white);
    --jolly-text-muted: rgb(255 255 255 / 60%);
  }

  .search[expanded] {
    flex: 1 1 auto;
  }

  .header:has(.search[expanded]) .title {
    display: none;
  }

  .no-matches {
    margin: 0;
    padding: var(--jolly-space-2, 8px);
    color: var(--jolly-text-muted, ${kFallback.text});
    text-align: center;
  }

  .chevron {
    transition: transform var(--jolly-duration-base, 160ms)
      var(--jolly-easing, ease);
  }

  :host(:not([collapsed])) .chevron {
    transform: rotate(90deg);
  }

  @media (prefers-reduced-motion: reduce) {
    .chevron {
      transition: none;
    }
  }

  .content {
    --jolly-field-lead: var(--jolly-space-1, 4px);

    display: flex;
    overflow: auto;
    flex: 1 1 auto;
    flex-direction: column;
    gap: var(--jolly-row-gap, 4px);
    min-height: 0;
    padding: var(--jolly-space-1, 4px);
  }

  :host([disabled]) .content {
    opacity: 0.5;
    pointer-events: none;
  }

  ${contentScrollbar}

  .live-region {
    ${visuallyHidden}
  }

  @media (forced-colors: active) {
    .header::before {
      display: none;
    }
  }
`;
