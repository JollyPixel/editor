// Import Third-party Dependencies
import { css } from "lit";

export const welcomeStyles = css`
  :host {
    display: contents;
  }

  jolly-dialog {
    --jolly-dialog-width: 560px;
    --jolly-dialog-inset: var(--jolly-space-4, 16px);
  }

  .intro p {
    margin: 0 0 var(--jolly-space-2, 8px);
    line-height: 1.55;
  }

  .intro p:last-child {
    margin-bottom: 0;
  }

  kbd {
    padding: 0 4px;
    border-radius: var(--jolly-radius-sm, 2px);
    background: var(--jolly-control-bg);
    font: inherit;
  }

  .paths {
    display: flex;
    flex-direction: column;
    gap: var(--jolly-space-1, 4px);
  }

  .path {
    display: flex;
    align-items: center;
    gap: var(--jolly-space-3, 12px);
    padding: 6px 10px;
    border: 1px solid transparent;
    border-radius: var(--jolly-radius-sm, 4px);
    background: var(--jolly-control-bg);
    color: var(--jolly-text);
    font: inherit;
    line-height: 1.55;
    text-align: start;
    cursor: pointer;
  }

  .path:hover {
    background: var(--jolly-control-bg-hover);
  }

  .path:focus-visible {
    outline: 2px solid var(--jolly-focus-ring);
    outline-offset: 1px;
  }

  .path[data-recommended] {
    border-color: var(--jolly-accent-fill);
    background: color-mix(in srgb, var(--jolly-accent-fill) 14%, var(--jolly-control-bg));
  }

  .path[data-recommended]:hover {
    background: color-mix(in srgb, var(--jolly-accent-fill) 22%, var(--jolly-control-bg));
  }

  .path-text {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .path-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .path-title {
    font-weight: 700;
  }

  .tag {
    padding: 0 6px;
    border-radius: var(--jolly-radius-sm, 2px);
    background: var(--jolly-surface-sunken);
    color: var(--jolly-text-muted);
  }

  .tag.recommended {
    background: var(--jolly-accent-fill);
    color: var(--jolly-text-on-fill);
  }

  .path-body {
    color: var(--jolly-text-muted);
  }

  .chevron {
    flex-shrink: 0;
    color: var(--jolly-text-muted);
  }
`;
