// Import Third-party Dependencies
import { css } from "lit";

export const cardRailStyles = css`
  .card-body.railed {
    display: grid;
    align-items: start;
    padding: 0;
    grid-template-columns: var(--card-rail) minmax(0, 1fr) var(--card-rail);

    --card-rail: calc(30px + 2 * var(--jolly-space-2));
  }

  .rail-page {
    min-width: 0;
    padding-block: var(--jolly-space-3);
  }

  .rail {
    position: sticky;
    top: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--jolly-space-1);
    padding-block: var(--jolly-space-2);
  }

  .rail jolly-button {
    --jolly-control-height: 30px;
    --jolly-icon-button-size: 30px;
    --jolly-control-bg: transparent;
    --jolly-icon-size: 20px;
  }
`;
