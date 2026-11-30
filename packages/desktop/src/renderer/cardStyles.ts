// Import Third-party Dependencies
import { css } from "lit";

export const cardStyles = css`
  :host {
    --desktop-gutter: var(--jolly-space-2);
    --desktop-radius: var(--jolly-radius-md);
    --desktop-board: var(--jolly-surface);
    --desktop-card: color-mix(
      in oklab,
      var(--jolly-surface),
      var(--jolly-surface-raised)
    );
    --desktop-card-hover: var(--jolly-surface-raised);
    --desktop-light: light-dark(
      rgb(255 255 255 / 70%),
      rgb(255 255 255 / 5%)
    );
    --desktop-shade: light-dark(rgb(0 0 0 / 7%), rgb(0 0 0 / 30%));
    --desktop-bevel:
      inset 0 1px 0 var(--desktop-light),
      inset 0 -1px 0 var(--desktop-shade);
  }

  section {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--jolly-space-3);
    padding: var(--jolly-space-2) var(--jolly-space-3);
    border-radius: var(--desktop-radius);
    background: var(--desktop-card);
    box-shadow: var(--desktop-bevel);
  }

  section:hover {
    background: var(--desktop-card-hover);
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
