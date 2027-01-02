// Import Third-party Dependencies
import { css } from "lit";

export const BAR_STYLES = css`
  .bar {
    --jolly-control-height: 26px;

    position: absolute;
    inset-block-start: var(--jolly-space-2);
    inset-inline-end: var(--jolly-space-5);
    z-index: 4;
    display: grid;
    gap: var(--jolly-space-1);
    width: min(440px, calc(100% - 2 * var(--jolly-space-5)));
    padding: var(--jolly-space-1);
    border: 1px solid var(--jolly-border);
    border-radius: var(--jolly-radius-md);
    color: var(--jolly-text);
    background: var(--jolly-surface-raised);
    box-shadow: var(--jolly-shadow-floating);
    font-family: var(--jolly-font-family);
    font-size: 12px;
    line-height: 1.5;
  }

  .bar.narrow {
    width: min(240px, calc(100% - 2 * var(--jolly-space-5)));
  }

  .bar-row {
    display: flex;
    align-items: center;
    gap: var(--jolly-space-1);
  }

  .bar input {
    flex: 1;
    box-sizing: border-box;
    min-width: 0;
    height: var(--jolly-control-height);
    padding-inline: var(--jolly-space-2);
    border: 0;
    border-radius: var(--jolly-radius-sm);
    color: inherit;
    background: var(--jolly-control-bg);
    font: inherit;
  }

  .bar input:focus-visible {
    outline: none;
    background: var(--jolly-control-bg-focus);
  }

  .bar-status {
    min-width: 9ch;
    color: var(--jolly-text-muted);
    text-align: center;
    white-space: nowrap;
  }

  .match {
    position: absolute;
    height: var(--script-line-height);
    background: color-mix(in srgb, var(--jolly-warning, #d29922) 30%, transparent);
  }

  .match.current {
    outline: 1px solid var(--jolly-warning, #d29922);
    background: color-mix(in srgb, var(--jolly-warning, #d29922) 55%, transparent);
  }
`;
