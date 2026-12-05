// Import Third-party Dependencies
import { css } from "lit";

export const easingEditorStyles = css`
  :host {
    --jolly-easing-editor-width: 220px;
    --jolly-easing-grid: color-mix(in oklab, var(--jolly-ink) 8%, transparent);
    --jolly-easing-baseline: color-mix(in oklab, var(--jolly-ink) 24%, transparent);
    --jolly-easing-curve: var(--jolly-text, CanvasText);

    display: block;
    width: var(--jolly-easing-editor-width);
    color: var(--jolly-text, CanvasText);
  }

  :host(:focus) {
    outline: none;
  }

  :host([disabled]) {
    opacity: 0.5;
    pointer-events: none;
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--jolly-space-1, 4px);
  }

  .graph {
    display: block;
    width: 100%;
    height: auto;
    border-radius: var(--jolly-radius-sm, 2px);
    background: var(--jolly-control-bg);
    touch-action: none;
  }

  .grid line {
    stroke: var(--jolly-easing-grid);
    stroke-width: 1;
  }

  .grid .baseline {
    stroke: var(--jolly-easing-baseline);
  }

  .arm {
    stroke: var(--jolly-easing-baseline);
    stroke-width: 1.5;
  }

  .curve {
    fill: none;
    stroke: var(--jolly-easing-curve);
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .handle {
    fill: var(--jolly-easing-curve);
    stroke: var(--jolly-surface-raised, Canvas);
    stroke-width: 1.5;
    cursor: grab;
  }

  .handle:active {
    cursor: grabbing;
  }

  .handle:focus-visible {
    outline: none;
    stroke: var(--jolly-focus-ring);
    stroke-width: 3;
  }

  :host([readonly]) .handle {
    cursor: default;
  }

  .fields {
    --jolly-label-width: 10ch;
    --jolly-field-inset-start: 0px;
    --jolly-gutter-width: 0px;

    display: flex;
    flex-direction: column;
    gap: var(--jolly-space-1, 4px);
  }
`;
