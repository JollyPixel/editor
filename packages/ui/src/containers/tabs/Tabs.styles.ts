// Import Third-party Dependencies
import { css } from "lit";

// Import Internal Dependencies
import { kFallback } from "../../theme/styles/fallbacks.ts";
import {
  focusRing,
  truncate
} from "../../theme/styles/mixins.ts";

export const tabsStyles = css`
  :host {
    display: flex;
    min-width: 0;
    min-height: 0;
    flex-direction: column;
    color: var(--jolly-text, ${kFallback.text});
    font: inherit;
  }

  :host([orientation="vertical"]) {
    flex-direction: row;
  }

  .strip {
    display: flex;
    min-width: 0;
    flex: 0 0 auto;
    align-items: stretch;
  }

  .list {
    display: flex;
    min-width: 0;
    flex: 0 1 auto;
    gap: 1px;
  }

  :host([orientation="vertical"]) .strip,
  :host([orientation="vertical"]) .list {
    flex-direction: column;
  }

  slot[name="list-end"] {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
  }

  .item {
    position: relative;
    min-height: var(--jolly-control-height, 20px);
    display: flex;
    min-width: 0;
    flex: 0 0 auto;
    align-items: stretch;
    border-radius: var(--jolly-radius-sm, 2px) var(--jolly-radius-sm, 2px) 0 0;
    background: transparent;
    color: var(--jolly-text-muted, ${kFallback.text});
    text-align: center;
    transition:
      background-color var(--jolly-duration-fast, 100ms) var(--jolly-easing, ease),
      color var(--jolly-duration-fast, 100ms) var(--jolly-easing, ease);
  }

  .item::after {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    height: 2px;
    background: transparent;
    content: "";
  }

  .item:hover:not([data-disabled]) {
    background: var(--jolly-tab-bg-hover, ${kFallback.controlBg});
    color: var(--jolly-text, ${kFallback.text});
  }

  .item:has(button:focus-visible) {
    ${focusRing}

    outline-offset: -2px;
  }

  .item[data-selected] {
    background: var(--jolly-tab-selected-bg, ${kFallback.folderHeaderBg});
    color: var(--jolly-accent-text);
  }

  .item[data-selected]:hover {
    background: var(--jolly-tab-selected-bg-hover, ${kFallback.folderHeaderBgHover});
    color: var(--jolly-accent-text);
  }

  .item[data-selected]::after {
    background: var(--jolly-accent-fill);
  }

  .item[data-disabled] {
    opacity: 0.5;
  }

  :host([orientation="vertical"]) .item {
    border-radius: var(--jolly-radius-sm, 2px) 0 0 var(--jolly-radius-sm, 2px);
  }

  :host([orientation="vertical"]) .item::after {
    inset: 0 0 0 auto;
    width: 2px;
    height: auto;
  }

  button {
    padding: 0 var(--jolly-space-2, 8px);
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: inherit;
    cursor: pointer;
  }

  button:focus-visible {
    outline: none;
  }

  button:disabled,
  button[aria-disabled="true"] {
    cursor: default;
  }

  .label {
    display: flex;
    min-width: 0;
    flex: 1 1 auto;
    align-items: center;
    justify-content: center;
    gap: var(--jolly-space-1, 4px);
  }

  .text {
    ${truncate}

    min-width: 0;
    max-width: var(--jolly-tab-text-max-width, none);
    padding-block: 0.3em;
    text-box: trim-both cap alphabetic;
  }

  .icon {
    width: var(--jolly-tab-icon-size, 16px);
    height: var(--jolly-tab-icon-size, 16px);
    flex: 0 0 auto;
  }

  .icon-slot {
    position: relative;
    display: inline-flex;
    flex: 0 0 auto;
  }

  .icon-slot .modified {
    position: absolute;
    inset-block-start: -3px;
    inset-inline-end: -3px;
    box-shadow: 0 0 0 2px var(--jolly-tab-marker-ring, transparent);
  }

  .icon-slot .corner {
    position: absolute;
    inset-block-end: -4px;
    inset-inline-end: -5px;
    display: grid;
    width: var(--jolly-tab-corner-size, 13px);
    height: var(--jolly-tab-corner-size, 13px);
    box-sizing: border-box;
    place-items: center;
    box-shadow: 0 0 0 2px var(--jolly-tab-marker-ring, transparent);
    color: var(--jolly-text-on-fill, #fff);
    font-size: 9px;
    font-weight: 700;
    line-height: 1;
  }

  .icon-slot .failed {
    border-radius: 50%;
    background: var(--jolly-ink-danger, ${kFallback.inkDanger});
  }

  .icon-slot .detached {
    border-radius: 3px;
    background: var(--jolly-accent-fill, ${kFallback.focusRing});
  }

  .icon-slot .detached::before {
    width: 7px;
    height: 6px;
    box-sizing: border-box;
    border: 1.25px solid currentcolor;
    border-top-width: 2.5px;
    border-radius: 1px;
    content: "";
  }

  .loading {
    position: absolute;
    height: 2px;
    overflow: hidden;
    inset-block-end: 0;
    inset-inline: 0;
    pointer-events: none;
  }

  .loading::before {
    position: absolute;
    width: 45%;
    background: linear-gradient(
      90deg,
      transparent,
      var(--jolly-tab-loading-color, var(--jolly-accent-fill, ${kFallback.focusRing})),
      transparent
    );
    animation: jolly-tab-loading 1.3s ease-in-out infinite;
    content: "";
    inset-block: 0;
  }

  @keyframes jolly-tab-loading {
    from {
      transform: translateX(-100%);
    }

    to {
      transform: translateX(222%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .loading::before {
      width: 100%;
      animation: none;
    }
  }

  .item[data-detached] {
    outline:
      1px dashed
      var(--jolly-tab-detached-border, var(--jolly-border-strong, ${kFallback.borderStrong}));
    outline-offset: -1px;
  }

  .list > .item[data-lifted] {
    z-index: 1;
    background-color: var(--jolly-surface-raised, #fff);
    color: var(--jolly-text, ${kFallback.text});
    box-shadow: var(--jolly-shadow-floating, 0 4px 16px rgb(0 0 0 / 30%));
  }

  .badge {
    flex: 0 0 auto;
    min-width: 1ch;
    padding: 0 4px;
    border-radius: var(--jolly-radius-sm, 2px);
    background: var(--jolly-tab-badge-bg, ${kFallback.tabBadgeBg});
    color: var(--jolly-tab-badge-fg, ${kFallback.tabBadgeFg});
    font-size: 0.85em;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1.5;
  }

  :host(:not([orientation="vertical"])) .item[data-closable] .label,
  :host(:not([orientation="vertical"])) .item[data-action] .label {
    padding-inline-end: var(--jolly-space-1, 4px);
  }

  .action-anchor {
    position: relative;
    width: 0;
    flex: 0 0 auto;
  }

  .action {
    position: absolute;
    display: inline-grid;
    width: 20px;
    height: 20px;
    padding: 0;
    border-radius: var(--jolly-radius-sm, 2px);
    margin: auto 0;
    inset-block: 0;
    inset-inline-end: 2px;
    place-items: center;
    color: inherit;
    opacity: 0;
    pointer-events: none;
    transition:
      background-color var(--jolly-duration-fast, 100ms) var(--jolly-easing, ease),
      opacity var(--jolly-duration-fast, 100ms) var(--jolly-easing, ease);
  }

  .item:is(:hover, :has(:focus-visible)) .action {
    opacity: 0.9;
    pointer-events: auto;
  }

  .item[data-action]:is(:hover, :has(:focus-visible)) .label {
    mask-image: linear-gradient(to left, transparent 24px, #000 36px);
  }

  .item[data-detaching] {
    opacity: 0.5;
  }

  .action jolly-icon {
    width: 14px;
    height: 14px;
  }

  .action:hover {
    background: var(--jolly-tab-bg-hover, ${kFallback.controlBg});
    opacity: 1;
  }

  .close {
    display: inline-grid;
    width: var(--jolly-tab-close-size, 14px);
    height: var(--jolly-tab-close-size, 14px);
    flex: 0 0 auto;
    padding: 0;
    border-radius: 50%;
    margin: auto var(--jolly-space-1, 4px) auto 0;
    place-items: center;
    color: inherit;
    opacity: 0.6;
    transition:
      background-color var(--jolly-duration-fast, 100ms) var(--jolly-easing, ease),
      color var(--jolly-duration-fast, 100ms) var(--jolly-easing, ease),
      opacity var(--jolly-duration-fast, 100ms) var(--jolly-easing, ease);
  }

  .close jolly-icon {
    width: var(--jolly-tab-close-icon-size, 8px);
    height: var(--jolly-tab-close-icon-size, 8px);
  }

  .item:not(:hover, [data-selected], :has(:focus-visible)) .close {
    opacity: var(--jolly-tab-close-rest-opacity, 0.6);
  }

  .close:hover:not(:disabled) {
    background: var(--jolly-tab-close-bg-hover, ${kFallback.tabCloseBgHover});
    color: var(--jolly-tab-close-fg-hover, ${kFallback.inkDanger});
    opacity: 1;
  }

  .modified {
    width: var(--jolly-tab-modified-size, 8px);
    height: var(--jolly-tab-modified-size, 8px);
    flex: 0 0 auto;
    border-radius: 50%;
    background: currentcolor;
  }

  .close .failed,
  .failed {
    width: var(--jolly-tab-status-size, 10px);
    height: var(--jolly-tab-status-size, 10px);
    flex: 0 0 auto;
    color: var(--jolly-ink-danger, ${kFallback.inkDanger});
  }

  .item[data-marked]:not(:hover) .close {
    opacity: 1;
  }

  .item:not(:hover) .close .marker + jolly-icon,
  .item:hover .close .marker {
    display: none;
  }

  :host([variant="skew"]) {
    --jolly-tab-skew: 8px;
    --jolly-tab-skew-seam: 2px;
    --jolly-tab-skew-fill: var(--jolly-control-bg, ${kFallback.controlBg});
    --jolly-tab-skew-fill-hover: var(--jolly-control-bg-hover, ${kFallback.controlBg});
  }

  :host([variant="skew"]) .list {
    gap: 0;
  }

  :host([variant="skew"]) .item,
  :host([variant="skew"]) ::slotted([slot="list-end"]) {
    min-height: calc(var(--jolly-control-height, 20px) + 8px);
    box-sizing: border-box;
    padding-inline: var(--jolly-tab-skew);
    border-radius: 0;
    background: var(--jolly-tab-skew-fill);
    clip-path: polygon(
      var(--jolly-tab-skew) 0,
      100% 0,
      calc(100% - var(--jolly-tab-skew)) 100%,
      0 100%
    );
  }

  :host([variant="skew"]) .item + .item,
  :host([variant="skew"]) ::slotted([slot="list-end"]) {
    margin-inline-start: calc(
      var(--jolly-tab-skew-seam) - var(--jolly-tab-skew)
    );
  }

  :host([variant="skew"]) .item:hover:not([data-disabled]),
  :host([variant="skew"]) ::slotted([slot="list-end"]:hover) {
    background: var(--jolly-tab-skew-fill-hover);
  }

  :host([variant="skew"]) .item[data-selected] {
    background: var(--jolly-tab-selected-bg, ${kFallback.folderHeaderBg});
  }

  :host([variant="skew"]) .item[data-selected]:hover {
    background: var(--jolly-tab-selected-bg-hover, ${kFallback.folderHeaderBgHover});
  }

  :host([variant="skew"]) slot[name="list-end"] {
    align-items: stretch;
  }

  :host([variant="skew"]) ::slotted([slot="list-end"]) {
    display: inline-flex;
    align-items: center;

    --jolly-control-bg: transparent;
    --jolly-control-bg-hover: transparent;
    --jolly-control-bg-active: transparent;
  }

  :host([variant="line"]) .list {
    flex: 1 1 auto;
    gap: var(--jolly-tab-line-gap, 2px);
  }

  :host([variant="line"]) .item {
    min-width: 12px;
    max-width: var(--jolly-tab-line-max-width, 120px);
    height: var(--jolly-tab-line-hit, 8px);
    min-height: 0;
    flex: 1 1 0;
    border-radius: 0;
    background: transparent;
  }

  :host([variant="line"]) .item::after {
    bottom: calc(50% - var(--jolly-tab-line-size, 3px) / 2);
    height: var(--jolly-tab-line-size, 3px);
    border-radius: var(--jolly-tab-line-size, 3px);
    background: var(--jolly-tab-line-fill, ${kFallback.controlBg});
    pointer-events: none;
  }

  :host([variant="line"]) .item:hover::after {
    background: var(--jolly-tab-line-fill-hover, ${kFallback.borderStrong});
  }

  :host([variant="line"]) .item[data-selected]::after {
    background: var(--jolly-accent-fill);
  }

  :host([variant="line"]) .label {
    padding: 0;
  }

  :host([variant="line"]) :is(.badge, .marker, .action, .close) {
    display: none;
  }

  .tip {
    position: absolute;
    z-index: 10;
    top: calc(100% + 2px);
    left: 0;
    display: flex;
    flex-direction: column;
    padding: 3px 8px;
    border-radius: var(--jolly-radius-sm, 2px);
    background: var(--jolly-surface-raised);
    box-shadow: var(--jolly-shadow-overlay);
    color: var(--jolly-text, ${kFallback.text});
    text-align: start;
    white-space: pre;
    pointer-events: none;
    opacity: 0;
    visibility: hidden;
    transition: opacity var(--jolly-duration-fast, 100ms) var(--jolly-easing, ease);
  }

  .tip-detail {
    color: var(--jolly-text-muted, ${kFallback.text});
  }

  .item:hover .tip,
  .item:has(.label:focus-visible) .tip {
    opacity: 1;
    visibility: visible;
  }

  .panels {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
  }
`;
