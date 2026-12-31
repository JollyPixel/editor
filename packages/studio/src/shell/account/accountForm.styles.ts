// Import Third-party Dependencies
import { css } from "lit";

export const accountFormStyles = css`
  .account-form {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    align-items: center;
    gap: var(--jolly-row-gap, 4px) var(--jolly-space-2);
  }

  .account-form label {
    display: contents;
    color: var(--jolly-text-muted);
  }

  .account-form input {
    height: var(--jolly-control-height, 20px);
    padding: 0 var(--jolly-space-1);
    border: 0;
    border-radius: var(--jolly-radius-sm);
    background: var(--jolly-control-bg);
    color: var(--jolly-text);
    font: inherit;
  }

  .account-form input:hover:not(:disabled) {
    background: var(--jolly-control-bg-hover);
  }

  .account-form input:focus-visible {
    background: var(--jolly-control-bg-focus);
    outline: none;
  }

  .account-form > :not(label) {
    grid-column: 1 / -1;
  }

  .account-error {
    margin: 0;
    color: var(--jolly-danger);
  }

  .account-notice {
    margin: 0;
    color: var(--jolly-text-muted);
  }
`;
