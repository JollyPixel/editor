// Import Third-party Dependencies
import { css } from "lit";

export const projectsPageStyles = css`
  :host {
    --projects-gutter: var(--jolly-space-2);
    --projects-radius: var(--jolly-radius-md);
    --projects-board: var(--jolly-surface);
    --projects-card: color-mix(
      in oklab,
      var(--jolly-surface),
      var(--jolly-surface-raised)
    );
    --projects-light: light-dark(
      rgb(255 255 255 / 70%),
      rgb(255 255 255 / 5%)
    );
    --projects-shade: light-dark(rgb(0 0 0 / 7%), rgb(0 0 0 / 30%));
    --projects-bevel:
      inset 0 1px 0 var(--projects-light),
      inset 0 -1px 0 var(--projects-shade);
    --jolly-control-height: 28px;

    display: block;
    flex: 1;
    min-height: 0;
    color: var(--jolly-text);
  }

  main {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--projects-gutter);
    width: min(880px, 100%);
    height: 100%;
    margin: 0 auto;
    padding: var(--projects-gutter);
  }

  header {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--jolly-space-3);
    padding: var(--jolly-space-3) var(--jolly-space-4);
    border-radius: var(--projects-radius);
    background: var(--projects-board);
    box-shadow: var(--projects-bevel);

    --jolly-avatar-size: 34px;
  }

  .who {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .username {
    overflow: hidden;
    font-size: 16px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .standing {
    color: var(--jolly-text-muted);
  }

  .alert {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--projects-gutter);
    margin: 0;
    padding: var(--jolly-space-2) var(--jolly-space-3);
    border-radius: var(--projects-radius);
    background: color-mix(
      in oklab,
      var(--jolly-danger) 16%,
      var(--projects-board)
    );
    color: var(--jolly-danger);
  }

  .alert span {
    flex: 1;
    overflow-wrap: anywhere;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--jolly-accent-text);
    font: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
  }

  .board {
    box-sizing: border-box;
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--projects-gutter);
    min-height: 0;
    padding: var(--projects-gutter);
    border-radius: var(--projects-radius);
    background: var(--projects-board);
    box-shadow: inset 0 -1px 0 var(--projects-shade);
  }

  .toolbar {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--projects-gutter);
  }

  .count {
    flex: 1;
    padding-inline-start: var(--jolly-space-1);
    color: var(--jolly-text-muted);
  }

  .projects {
    display: flex;
    flex-direction: column;
    gap: 6px;
    overflow: auto;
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
    display: grid;
    flex: none;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: var(--projects-radius);
    background: oklch(52% 0.13 var(--hue));
    color: white;
    font-size: 15px;
    font-weight: 600;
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

  .unavailable {
    overflow-wrap: anywhere;
    color: var(--jolly-warning);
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

  .empty {
    display: grid;
    flex: 1;
    place-content: center;
    justify-items: center;
    gap: var(--jolly-space-2);
    padding: var(--jolly-space-4);
    color: var(--jolly-text-muted);
    text-align: center;
  }

  .empty p {
    max-width: 44ch;
    margin: 0;
  }

  .empty .title {
    color: var(--jolly-text);
    font-size: 14px;
    font-weight: 600;
  }

  .ring {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: var(--projects-card);
    box-shadow: var(--projects-bevel);
  }

  .ring jolly-icon {
    width: 24px;
    height: 24px;

    --jolly-icon-tone-strength: 0%;
  }

  .actions {
    display: flex;
    gap: var(--projects-gutter);
    margin-top: var(--jolly-space-1);
  }

  .sign-in {
    display: flex;
    flex-direction: column;
    gap: var(--jolly-space-3);
    width: min(320px, 100%);
    padding: var(--jolly-space-4);
    border-radius: var(--projects-radius);
    background: var(--projects-card);
    box-shadow: var(--projects-bevel);
    text-align: start;
  }

  .sign-in label {
    display: flex;
    flex-direction: column;
    gap: var(--jolly-space-1);
  }

  .sign-in input {
    padding: var(--jolly-space-2);
    border: 1px solid var(--jolly-border);
    border-radius: var(--jolly-radius-sm);
    background: var(--jolly-control-bg);
    color: var(--jolly-text);
    font: inherit;
  }

  .sign-in input:focus-visible {
    outline: 2px solid var(--jolly-focus-ring);
    outline-offset: 1px;
  }
`;
