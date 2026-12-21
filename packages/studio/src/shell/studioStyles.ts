// Import Third-party Dependencies
import { css } from "lit";
import { titleBarInsets } from "@jolly-pixel/editor.host/frame";

export const studioStyles = css`
  :host {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    background: var(--studio-window);
    color: var(--jolly-text);
    font-family: var(--jolly-font-family);
    font-size: var(--jolly-font-size);

    --studio-gutter: var(--jolly-space-2);
    --studio-gutter-tight: var(--jolly-space-1);
    --studio-radius: var(--jolly-radius-md);
    --studio-board-radius: 4px;
    --studio-window: light-dark(
      var(--jolly-surface-sunken),
      color-mix(in oklab, var(--jolly-surface-sunken), black 12%)
    );
    --studio-board: var(--jolly-surface);
    --studio-card: color-mix(
      in oklab,
      var(--jolly-surface),
      var(--jolly-surface-raised)
    );
    --studio-card-head-height: 36px;
    --studio-light: light-dark(
      rgb(255 255 255 / 70%),
      rgb(255 255 255 / 5%)
    );
    --studio-shade: light-dark(rgb(0 0 0 / 7%), rgb(0 0 0 / 30%));
    --studio-bevel:
      inset 0 1px 0 var(--studio-light),
      inset 0 -1px 0 var(--studio-shade);
  }

  #studio-header {
    display: flex;
    flex: 0 0 auto;
    align-items: flex-end;
    gap: var(--studio-gutter);
    min-height: env(titlebar-area-height, 0px);
    padding-block: var(--studio-gutter) 0;
    ${titleBarInsets(css`var(--studio-gutter)`)}
    app-region: drag;
  }

  #studio-header.watching > * {
    opacity: 0.6;
  }

  jolly-frame-menu,
  studio-project-switcher {
    margin-block-end: 2px;
  }

  studio-project-switcher {
    margin-inline-end: calc(-1 * var(--studio-gutter-tight));
  }

  #editor-tabs::part(tab) {
    app-region: no-drag;
  }

  #editor-tabs {
    flex: 1 1 auto;
    min-width: 0;

    --jolly-control-height: 34px;
    --jolly-tab-icon-size: 20px;
    --jolly-tab-close-size: 20px;
    --jolly-tab-close-icon-size: 12px;
    --jolly-tab-text-max-width: 24ch;
    --jolly-tab-close-rest-opacity: 0;
    --jolly-tab-detached-border: var(--jolly-border-strong);
  }

  #editor-tabs::part(list) {
    gap: 2px;
  }

  #editor-tabs::part(tab) {
    border-radius: var(--studio-radius) var(--studio-radius) 0 0;
    background: color-mix(in oklab, var(--studio-board) 50%, transparent);
    color: var(--jolly-text-muted);

    --jolly-tab-marker-ring: color-mix(in oklab, var(--studio-board) 50%, var(--studio-window));
  }

  #editor-tabs::part(tab):hover {
    background: color-mix(in oklab, var(--studio-board) 80%, transparent);
    color: var(--jolly-text);

    --jolly-tab-marker-ring: color-mix(in oklab, var(--studio-board) 80%, var(--studio-window));
  }

  #editor-tabs::part(tab-detached) {
    background: transparent;

    --jolly-tab-marker-ring: var(--studio-window);
  }

  #editor-tabs::part(tab-selected),
  #editor-tabs::part(tab-selected):hover {
    background: var(--studio-board);
    color: var(--jolly-text);
    box-shadow: inset 0 1px 0 var(--studio-light);

    --jolly-tab-marker-ring: var(--studio-board);
  }

  #editor-tabs::part(tab-selected)::after {
    background: transparent;
  }

  #editor-tabs::part(tab-dragging),
  #editor-tabs::part(tab-dragging):hover {
    background: var(--studio-board);
    color: var(--jolly-text);
    box-shadow:
      inset 0 1px 0 var(--studio-light),
      var(--jolly-shadow-floating);
  }

  #editor-tabs::part(close) {
    margin-inline: 4px;
  }

  #studio-actions {
    flex: 0 0 auto;
    gap: var(--studio-gutter);
    margin-block-end: 2px;
    app-region: no-drag;
  }

  #studio-actions .divider {
    align-self: stretch;
    width: 1px;
    margin-block: 6px;
    background: var(--jolly-border);
  }

  studio-play-button[hidden] + .divider,
  #studio-actions .divider:has(+ studio-watchers[hidden]) {
    display: none;
  }

  #studio-body {
    display: flex;
    flex: 1;
    min-height: 0;
  }

  #workbench {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    margin: 0 var(--studio-gutter) var(--studio-gutter);
    padding: var(--studio-gutter);
    overflow: hidden;
    border-radius: 0 var(--studio-board-radius) var(--studio-board-radius);
    background: var(--studio-board);
    box-shadow: inset 0 -1px 0 var(--studio-shade);
  }

  #workbench:has(#editor-frames > iframe:not([hidden])) {
    margin: 0 var(--studio-gutter-tight) var(--studio-gutter-tight);
    padding: var(--studio-gutter-tight);
    border-radius: var(--studio-board-radius);
  }

  #editor-frames {
    position: relative;
    flex: 1;
    min-height: 0;
  }

  #editor-frames:has(> iframe:not([hidden]))::after {
    position: absolute;
    inset: 0;
    border-radius: var(--studio-board-radius);
    box-shadow: 0 0 0 calc(var(--studio-board-radius) / 2) var(--studio-board);
    content: "";
    pointer-events: none;
  }

  #editor-frames iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
  }

  #editor-frames iframe[hidden] {
    display: none;
  }

  .studio-page {
    height: 100%;
  }

  .studio-page[hidden] {
    display: none;
  }

  jolly-notifications {
    --jolly-notifications-inset: calc(var(--studio-gutter) * 3);
  }
`;
