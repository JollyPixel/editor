// Import Third-party Dependencies
import { css } from "lit";

// Import Internal Dependencies
import { kFallback } from "../../theme/styles/fallbacks.ts";
import { fillTransition } from "../../theme/styles/mixins.ts";

export const buttonStyles = css`
  :host {
    display: inline-flex;
    font-family: var(--jolly-font-family, ui-monospace, monospace);
    font-size: var(--jolly-font-size, 11px);
  }

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--jolly-space-1, 4px);
    width: 100%;
    height: var(--jolly-control-height, 20px);
    padding: 0 var(--jolly-space-2, 8px);
    border: 0;
    border-radius: var(--jolly-radius-sm, 2px);
    background: var(--jolly-control-bg, ${kFallback.controlBg});
    color: var(--jolly-text, ${kFallback.text});
    font: inherit;
    white-space: nowrap;
    cursor: pointer;

    ${fillTransition}
  }

  button:hover:not(:disabled) {
    background: var(--jolly-control-bg-hover);
  }

  button:active:not(:disabled) {
    background: var(--jolly-control-bg-active);
  }

  button[aria-pressed="true"] {
    background: var(--jolly-button-pressed-bg, var(--jolly-control-bg, ${kFallback.controlBg}));
  }

  button[aria-pressed="true"]:hover:not(:disabled) {
    background: var(--jolly-button-pressed-bg-hover, var(--jolly-control-bg-hover));
  }

  /* Focus is a fill step, which has to beat hover because they share a channel. */
  button:focus-visible {
    background: var(--jolly-control-bg-focus);
    outline: none;
  }

  button:hover:not(:disabled),
  button:focus-visible {
    --jolly-icon-tone-strength: var(--jolly-icon-tone-engaged, 100%);
  }

  :host([variant="accent"]) button:is(*, :hover, :focus-visible),
  :host([variant="success"]) button:is(*, :hover, :focus-visible),
  :host([variant="danger"]) button:is(*, :hover, :focus-visible) {
    --jolly-icon-tone-strength: 0%;
  }

  :host([variant="accent"]) button {
    background: var(--jolly-accent-fill);
    color: var(--jolly-text-on-fill);
  }

  :host([variant="accent"]) button:hover:not(:disabled) {
    background: var(--jolly-accent-fill-hover);
  }

  :host([variant="accent"]) button:focus-visible,
  :host([variant="accent"]) button:active:not(:disabled) {
    background: var(--jolly-accent-fill-focus);
  }

  :host([variant="success"]) button {
    background: var(--jolly-intent-success-fill);
    color: var(--jolly-text-on-fill);
  }

  :host([variant="success"]) button:hover:not(:disabled) {
    background: color-mix(in oklab, var(--jolly-intent-success-fill) 88%, white);
  }

  :host([variant="success"]) button:focus-visible,
  :host([variant="success"]) button:active:not(:disabled) {
    background: color-mix(in oklab, var(--jolly-intent-success-fill) 76%, white);
  }

  :host([variant="danger"]) button {
    background: var(--jolly-invalid-bg);
    color: var(--jolly-danger);
  }

  :host([variant="danger"]) button:hover:not(:disabled) {
    background: var(--jolly-invalid-bg-hover);
  }

  :host([variant="danger"]) button:focus-visible,
  :host([variant="danger"]) button:active:not(:disabled) {
    background: var(--jolly-invalid-bg-focus);
  }

  button[aria-pressed="false"] jolly-icon {
    opacity: 0.4;
  }

  :host([disabled]) button {
    --jolly-icon-tone-strength: 0%;

    opacity: 0.5;
    cursor: default;
  }

  /*
   * Icon-only buttons use a square target.
   */
  :host([icon-only]) button {
    width: var(--jolly-icon-button-size, 32px);
    padding: 0;
  }
`;
