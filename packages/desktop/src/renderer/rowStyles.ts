// Import Third-party Dependencies
import { css } from "lit";

export const rowStyles = css`
  section {
    display: flex;
    align-items: center;
    gap: var(--jolly-space-2);
    padding: var(--jolly-space-2);
    border: 1px solid var(--jolly-border);
    border-radius: var(--jolly-radius-sm);
    background: var(--jolly-surface-raised);
  }

  .name {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .detail {
    overflow: hidden;
    color: var(--jolly-text-muted);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .error {
    margin: 0;
    color: var(--jolly-danger);
  }
`;
