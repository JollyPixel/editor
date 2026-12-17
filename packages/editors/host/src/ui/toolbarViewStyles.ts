// Import Third-party Dependencies
import { css } from "lit";

export const EDITOR_TOOLBAR_VIEW_STYLES = css`
  .group {
    display: flex;
    align-items: center;
    gap: 1px;
    overflow: hidden;
    border-radius: var(--jolly-radius-sm, 2px);
  }

  .group > jolly-button {
    --jolly-radius-sm: 0px;
    --jolly-button-pressed-bg: var(--jolly-control-bg-focus);
    --jolly-button-pressed-bg-hover: var(--jolly-control-bg-active);
  }

  .separator {
    flex: none;
    width: 8px;
    height: 1px;
    margin-inline: var(--jolly-space-1, 4px);
    background: var(--jolly-border);
  }
`;

export const EDITOR_TOOLBAR_POPOVER_GAP = 4;
