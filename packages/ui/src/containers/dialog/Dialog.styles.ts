// Import Third-party Dependencies
import { css } from "lit";

// Import Internal Dependencies
import { kFallback } from "../../theme/styles/fallbacks.ts";
import {
  fillTransition,
  headerTexture,
  overlayMotion,
  truncate
} from "../../theme/styles/mixins.ts";

export const dialogStyles = css`
  :host {
    --jolly-dialog-chrome-bg: color-mix(
      in oklab,
      var(--jolly-ink) 4%,
      var(--jolly-surface-raised, ${kFallback.controlBg})
    );
    --jolly-dialog-chrome-padding: calc(var(--jolly-row-height, 20px) * 0.4);
    --jolly-dialog-inset: var(--jolly-space-3, 12px);
    --jolly-dialog-backdrop: var(--jolly-scrim, ${kFallback.scrim});

    font-family: var(--jolly-font-family, ui-monospace, monospace);
    font-size: var(--jolly-font-size, 11px);
  }

  :host([size="sm"]) {
    --jolly-dialog-width: 360px;
  }

  :host([size="md"]) {
    --jolly-dialog-width: 480px;
  }

  :host([size="lg"]) {
    --jolly-dialog-width: 640px;
  }

  dialog {
    min-width: min(320px, calc(100vw - 32px));
    max-width: min(560px, calc(100vw - 32px));
    max-height: min(calc(100dvh - 32px), 800px);
    padding: 0;
    overflow: clip;
    border: 0;
    border-radius: var(--jolly-radius-md, 6px);
    background: transparent;
    box-shadow: var(--jolly-shadow-modal, 0 12px 40px rgb(0 0 0 / 40%));
    color: var(--jolly-text, ${kFallback.text});
    font: inherit;
  }

  :host([size]:not([size=""])) dialog {
    width: min(var(--jolly-dialog-width), calc(100vw - 32px));
    min-width: 0;
    max-width: none;
  }

  dialog[open] {
    display: flex;
    flex-direction: column;
  }

  dialog:focus,
  dialog:focus-visible {
    outline: none;
  }

  dialog::backdrop {
    background: var(--jolly-dialog-backdrop);
    backdrop-filter: var(--jolly-dialog-backdrop-filter, blur(2px));
  }

  ${overlayMotion}

  @media not (forced-colors: active) {
    :host([intent="info"]) {
      --jolly-dialog-header-bg: var(--jolly-intent-info-fill);
    }

    :host([intent="success"]) {
      --jolly-dialog-header-bg: var(--jolly-intent-success-fill);
    }

    :host([intent="warning"]) {
      --jolly-dialog-header-bg: var(--jolly-intent-warning-fill);
    }

    :host([intent="danger"]) {
      --jolly-dialog-header-bg: var(--jolly-intent-danger-fill);
    }
  }

  header {
    position: relative;
    display: flex;
    align-items: center;
    flex: none;
    gap: var(--jolly-space-2, 8px);
    min-height: var(--jolly-row-height, 20px);
    overflow: hidden;
    padding: var(--jolly-dialog-chrome-padding) var(--jolly-dialog-inset);
    background: var(
      --jolly-dialog-header-bg,
      ${kFallback.paneHeaderBg}
    );
    color: var(--jolly-text-on-fill, white);
    font-weight: 600;
    letter-spacing: 0.08em;
  }

  header::before {
    ${headerTexture}
  }

  .icon {
    position: relative;
    z-index: 1;
    flex: 0 0 auto;

    --jolly-icon-size: 14px;
    --jolly-surface: var(--jolly-dialog-header-bg);
    --jolly-icon-tone-strength: var(--jolly-icon-tone-engaged, 100%);
  }

  :host([toned]) .icon,
  :host([intent]:not([intent=""])) .icon {
    --jolly-icon-tone-strength: 0%;
  }

  .title {
    position: relative;
    z-index: 1;
    flex: 1 1 auto;
    min-width: 0;

    ${truncate}
  }

  .heading {
    display: block;
    width: auto;
    max-width: 100%;
    min-width: 6ch;
    height: var(--jolly-row-height, 20px);
    position: relative;
    z-index: 1;
    field-sizing: content;
    padding: 0 var(--jolly-space-1, 4px);
    border: 0;
    border-radius: var(--jolly-radius-sm, 2px);
    background: rgb(255 255 255 / 12%);
    color: inherit;
    font: inherit;
    letter-spacing: inherit;

    ${truncate}

    ${fillTransition}
  }

  .heading:hover {
    background: rgb(255 255 255 / 18%);
  }

  .heading:focus {
    background: rgb(255 255 255 / 26%);
    outline: none;
  }

  header.closable {
    padding-inline-end: calc(
      var(--jolly-dialog-inset) + var(--jolly-row-height, 20px)
    );
  }

  .close {
    position: absolute;
    inset-block-start: var(--jolly-dialog-chrome-padding);
    inset-inline-end: calc(
      var(--jolly-dialog-inset) - var(--jolly-space-1, 4px)
    );
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--jolly-row-height, 20px);
    height: var(--jolly-row-height, 20px);
    padding: 0;
    border: 0;
    border-radius: var(--jolly-radius-sm, 2px);
    background: transparent;
    color: var(--jolly-text-on-fill, white);
    cursor: pointer;

    --jolly-icon-size: 14px;

    ${fillTransition}
  }

  .close:hover {
    background: rgb(255 255 255 / 18%);
  }

  .close:focus-visible {
    background: rgb(255 255 255 / 26%);
    outline: none;
  }

  @media (forced-colors: active) {
    :host {
      --jolly-dialog-backdrop: rgb(0 0 0 / 55%);
    }

    header::before {
      display: none;
    }
  }

  .body {
    --jolly-field-inset-start: 0px;
    --jolly-dialog-body-bg: var(--jolly-surface-raised, ${kFallback.controlBg});

    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: var(--jolly-space-2, 8px);
    min-height: 0;
    overflow: hidden auto;
    overscroll-behavior: contain;
    padding: var(--jolly-dialog-inset);
    background:
      linear-gradient(var(--jolly-dialog-body-bg) 40%, transparent)
        top / 100% 16px no-repeat local,
      linear-gradient(transparent, var(--jolly-dialog-body-bg) 60%)
        bottom / 100% 16px no-repeat local,
      radial-gradient(farthest-side at 50% 0, rgb(0 0 0 / 22%), transparent)
        top / 100% 6px no-repeat scroll,
      radial-gradient(farthest-side at 50% 100%, rgb(0 0 0 / 22%), transparent)
        bottom / 100% 6px no-repeat scroll,
      var(--jolly-dialog-body-bg);
  }

  .body > slot::slotted(*) {
    flex-shrink: 0;
    margin: 0;
  }

  footer {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--jolly-space-2, 8px);
    padding: var(--jolly-dialog-chrome-padding) var(--jolly-dialog-inset);
    border-top: 1px solid var(--jolly-divider);
    background: var(--jolly-dialog-chrome-bg);
  }

  .leading {
    display: flex;
    gap: var(--jolly-space-2, 8px);
    margin-inline-end: auto;
  }

  footer[hidden],
  .leading[hidden] {
    display: none;
  }

  footer ::slotted([slot="actions"][variant="danger"]),
  .confirmation [variant="danger"] {
    --jolly-invalid-bg: var(--jolly-intent-danger-fill);
    --jolly-invalid-bg-hover: color-mix(
      in oklab,
      var(--jolly-intent-danger-fill) 86%,
      black
    );
    --jolly-invalid-bg-focus: color-mix(
      in oklab,
      var(--jolly-intent-danger-fill) 76%,
      black
    );
    --jolly-danger: var(--jolly-text-on-fill, white);
  }

  .body[inert] {
    opacity: 0.45;
  }

  slot[hidden] {
    display: none;
  }

  footer.danger {
    background: color-mix(
      in oklab,
      var(--jolly-intent-danger-fill) 14%,
      var(--jolly-dialog-chrome-bg)
    );
  }

  .confirmation {
    display: flex;
    flex: 1 1 auto;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--jolly-space-2, 8px);
    min-width: 0;
  }

  .message {
    flex: 1 1 0;
    min-width: min(24ch, 100%);
    margin: 0;
    line-height: 1.4;
    contain: inline-size;
  }
`;
