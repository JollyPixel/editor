// Import Third-party Dependencies
import { css } from "lit";

// Import Internal Dependencies
import {
  overlayMotion,
  truncate
} from "../../theme/styles/mixins.ts";

export const easingStyles = css`
  .value .trigger {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: var(--jolly-space-1, 4px);
    min-width: 0;
    padding-inline-end: calc(var(--jolly-space-1, 4px) * 2 + 12px);
    text-align: start;
    cursor: pointer;
  }

  .value .trigger[aria-expanded="true"] {
    background: var(--jolly-control-bg-focus);
  }

  :host([disabled]) .value .trigger {
    cursor: default;
  }

  .value .thumbnail {
    display: block;
    flex: 0 0 auto;
    width: 28px;
    height: 16px;
    overflow: visible;
  }

  .value .thumbnail path {
    fill: none;
    stroke: var(--jolly-text, CanvasText);
    stroke-width: 1.5;
    stroke-linejoin: round;
  }

  .value .name {
    flex: 1 1 auto;
    min-width: 0;

    ${truncate}
  }

  :host([mixed]) .value .name {
    color: var(--jolly-text-muted);
  }

  .value .chevron {
    position: absolute;
    top: 50%;
    right: var(--jolly-space-1, 4px);
    width: 10px;
    height: 10px;
    color: var(--jolly-text-muted);
    transform: translateY(-50%) rotate(90deg);
    pointer-events: none;
  }

  .value .popover {
    position: fixed;
    inset: auto;
    width: max-content;
    margin: 0;
    padding: var(--jolly-space-1, 4px);
    overflow: visible;
    border: none;
    border-radius: var(--jolly-radius-md, 6px);
    background: var(--jolly-surface-raised, Canvas);
    box-shadow: var(--jolly-shadow-overlay);
    color: var(--jolly-text, CanvasText);
  }

  ${overlayMotion}
`;
