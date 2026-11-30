// Import Third-party Dependencies
import { css } from "lit";

// Import Internal Dependencies
import { cardStyles } from "../cardStyles.ts";

export const serverPageStyles = [cardStyles, css`
  :host {
    display: block;
    flex: 1;
    min-height: 0;
    color: var(--jolly-text);
  }

  main {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--desktop-gutter);
    height: 100%;
    padding: 0 var(--desktop-gutter) var(--desktop-gutter);
  }

  header {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--jolly-space-3);
    padding: var(--jolly-space-3) var(--jolly-space-4);
    border-radius: var(--desktop-radius);
    background: var(--desktop-board);
    box-shadow: var(--desktop-bevel);
  }

  .dot {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--jolly-text-muted);
  }

  .dot[data-state="running"] {
    background: var(--jolly-success);
    box-shadow:
      0 0 0 4px color-mix(in oklab, var(--jolly-success) 22%, transparent);
  }

  .dot[data-state="starting"],
  .dot[data-state="stopping"] {
    background: var(--jolly-warning);
    animation: pulse 1s ease-in-out infinite;
  }

  .dot[data-state="failed"] {
    background: var(--jolly-danger);
    box-shadow:
      0 0 0 4px color-mix(in oklab, var(--jolly-danger) 22%, transparent);
  }

  @keyframes pulse {
    50% {
      opacity: 0.35;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .dot {
      animation: none !important;
    }
  }

  .headline {
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    min-width: 0;
    min-height: 44px;
  }

  .state {
    font-size: 18px;
    font-weight: 600;
    line-height: 1.25;
  }

  .url,
  .failure {
    overflow-wrap: anywhere;
    user-select: text;
  }

  .url {
    color: var(--jolly-accent-text);
  }

  .failure {
    color: var(--jolly-danger);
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

  header jolly-button {
    min-width: 96px;

    --jolly-control-height: 30px;
  }

  .alert {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--desktop-gutter);
    margin: 0;
    padding: var(--jolly-space-2) var(--jolly-space-3);
    border-radius: var(--desktop-radius);
    background: color-mix(
      in oklab,
      var(--jolly-danger) 16%,
      var(--desktop-board)
    );
    color: var(--jolly-danger);
  }

  .alert span {
    flex: 1;
    overflow-wrap: anywhere;
  }

  jolly-tabs {
    flex: 1;
    min-height: 0;

    --jolly-control-height: 32px;
    --jolly-tab-badge-bg: color-mix(
      in oklab,
      var(--jolly-danger) 28%,
      transparent
    );
    --jolly-tab-badge-fg: var(--jolly-danger);
  }

  jolly-tabs::part(list) {
    flex: 1 1 auto;
    gap: 4px;
  }

  jolly-tabs::part(tab) {
    flex: 1 1 0;
    border-radius: var(--desktop-radius) var(--desktop-radius) 0 0;
    background: color-mix(in oklab, var(--desktop-board) 50%, transparent);
    color: var(--jolly-text-muted);
  }

  jolly-tabs::part(tab):hover {
    background: color-mix(in oklab, var(--desktop-board) 80%, transparent);
    color: var(--jolly-text);
  }

  jolly-tabs::part(tab-selected),
  jolly-tabs::part(tab-selected):hover {
    background: var(--desktop-board);
    color: var(--jolly-text);
    box-shadow: inset 0 1px 0 var(--desktop-light);
  }

  jolly-tabs::part(tab-selected)::after {
    background: transparent;
  }

  .panel {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--desktop-gutter);
    height: 100%;
    padding: var(--desktop-gutter);
    border-radius: 0 0 var(--desktop-radius) var(--desktop-radius);
    background: var(--desktop-board);
    box-shadow: inset 0 -1px 0 var(--desktop-shade);
  }

  .toolbar {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--desktop-gutter);
  }

  .count {
    flex: 1;
    color: var(--jolly-text-muted);
  }

  .projects {
    display: flex;
    flex-direction: column;
    gap: 6px;
    overflow: auto;
  }

  .tile {
    display: grid;
    flex: none;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: var(--desktop-radius);
    background: oklch(52% 0.13 var(--hue));
    color: white;
    font-size: 15px;
    font-weight: 600;
  }

  .slug {
    font-weight: 600;
  }

  .root {
    text-align: left;
    direction: rtl;
  }

  .root span {
    direction: ltr;
    unicode-bidi: isolate;
  }

  .unavailable {
    overflow-wrap: anywhere;
    color: var(--jolly-warning);
  }

  section[data-unavailable] .tile {
    opacity: 0.55;
    filter: grayscale(1);
  }

  section[data-unavailable] .slug {
    color: var(--jolly-text-muted);
  }

  .forget {
    opacity: 0;
  }

  section:hover .forget,
  section:focus-within .forget {
    opacity: 1;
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
    background: var(--desktop-card);
    box-shadow: var(--desktop-bevel);
  }

  .ring jolly-spinner {
    font-size: 22px;
  }

  .ring jolly-icon {
    width: 24px;
    height: 24px;

    --jolly-icon-tone-strength: 0%;
  }

  .actions {
    display: flex;
    gap: var(--desktop-gutter);
    margin-top: var(--jolly-space-1);
  }

  .output {
    position: relative;
    display: flex;
    flex: 1;
    min-height: 0;
  }

  .log {
    flex: 1;
    overflow: auto;
    padding: var(--jolly-space-2) 0;
    border-radius: var(--desktop-radius);
    background: var(--jolly-surface-sunken);
    font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
    font-size: 12px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    user-select: text;
  }

  .log > div {
    padding: 1px var(--jolly-space-3);
    border-left: 3px solid transparent;
  }

  .log > .stderr {
    border-left-color: var(--jolly-danger);
    background: color-mix(in oklab, var(--jolly-danger) 8%, transparent);
    color: var(--jolly-danger);
  }

  .app {
    color: var(--jolly-text-muted);
  }

  .jump {
    position: absolute;
    right: var(--jolly-space-5);
    bottom: var(--jolly-space-3);
    box-shadow: var(--jolly-shadow-floating);
  }
`];
