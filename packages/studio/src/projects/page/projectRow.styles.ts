// Import Third-party Dependencies
import { css } from "lit";

export const projectRowStyles = css`
  .group {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  section {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--jolly-space-3);
    padding: var(--jolly-space-2) var(--jolly-space-3);
    border-radius: var(--projects-radius);
    background: var(--projects-card);
    box-shadow: var(--projects-bevel);
  }

  section:hover {
    background: var(--jolly-surface-raised);
  }

  .tile {
    width: 34px;
    height: 34px;
    border-radius: var(--projects-radius);
    font-size: 15px;
  }

  .name {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .slug {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .detail {
    color: var(--jolly-text-muted);
  }

  section[data-closed] .tile {
    opacity: 0.55;
    filter: grayscale(1);
  }

  section[data-closed] .slug {
    color: var(--jolly-text-muted);
  }

  .more {
    opacity: 0;
  }

  section:hover .more,
  section:focus-within .more {
    opacity: 1;
  }

  @media (hover: none) {
    .more {
      opacity: 1;
    }
  }
`;
