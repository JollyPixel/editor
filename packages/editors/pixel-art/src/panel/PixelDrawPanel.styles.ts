// Import Third-party Dependencies
import { css } from "lit";

export const panelStyles = css`
  :host {
    display: flex;
    flex-direction: row;
    height: 100%;
    font-family: var(--jolly-font-family, ui-monospace, monospace);

    --color-bg-surface: light-dark(#eef3f8, #131b24);
    --color-bg-overlay: light-dark(rgb(255 255 255 / 92%), rgb(24 34 48 / 92%));
    --color-bg-tooltip: light-dark(#dbe7f2, #0d1520);
    --color-bg-control: light-dark(#20344c, #2a3b52);
    --color-border: light-dark(#6f8caa, #56708a);
    --color-divider: light-dark(#c5d7e6, #22303c);
    --color-text: light-dark(#16232f, #e8eef5);
    --color-text-muted: light-dark(#465a6e, #90a4b7);
    --color-text-emphasis: light-dark(#0b1420, #fff);
    --color-text-on-accent: #fff;
    --color-accent: var(--jolly-area-fill, light-dark(#2f6fd8, #3a6fc2));
    --color-canvas-bg: light-dark(#d7e3ee, #0d151d);
    --color-swatch-edge: light-dark(transparent, rgb(255 255 255 / 22%));
    --texture-tab-height: calc(var(--jolly-control-height, 20px) + 2px);
    --jolly-ink: var(--color-text);
    --jolly-text: var(--color-text);
    --jolly-surface-raised: var(--color-bg-overlay);
    --jolly-control-bg: var(--color-bg-surface);
    --jolly-control-bg-hover: var(--color-divider);
    --jolly-control-bg-focus: var(--color-border);
    --jolly-focus-ring: var(--color-accent);
    --jolly-field-lead: 0px;
  }

  :host([theme="auto"][data-ambient-theme="light"]) {
    color-scheme: light;
  }

  :host([theme="auto"][data-ambient-theme="dark"]) {
    color-scheme: dark;
  }

  :host(:not([data-ready])) {
    visibility: hidden;
  }

  .rail {
    position: relative;
    z-index: 3;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: calc(46px + var(--jolly-edge-start, var(--jolly-space-1, 4px)));
    flex-shrink: 0;
    padding: 20px 7px 20px calc(3px + var(--jolly-edge-start, var(--jolly-space-1, 4px)));
    gap: 10px;
    background: var(--color-bg-surface);
    color: var(--color-text);
    user-select: none;
  }

  .rail-divider {
    width: 32px;
    height: 1px;
    flex-shrink: 0;
    background: var(--color-divider);
  }

  .canvas-area {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    overflow: clip;
  }

  .stage {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    container-type: inline-size;
    container-name: pixel-stage;
  }

  .dock-slot {
    position: relative;
    flex: 0 0 auto;
    height: 0;
    transition: height 0.2s cubic-bezier(0.2, 0, 0, 1);
  }

  .dock-slot:has(> .color-dock[open]) {
    height: 140px;
  }

  .dock-slot:has(> .normal-map-dock[open]) {
    height: 220px;
  }

  .color-dock,
  .normal-map-dock {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    visibility: hidden;
    transition: visibility 0.2s;
  }

  .color-dock {
    height: 140px;
  }

  .normal-map-dock {
    height: 220px;
  }

  .dock-slot > [open] {
    visibility: visible;
  }

  :host(:not([data-ready])) .dock-slot {
    height: 0;
  }

  :host(:not([data-ready])) .dock-slot > [open] {
    visibility: hidden;
  }

  .dock-slot:has(> [open]) > :not([open]) {
    transition: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .dock-slot,
    .color-dock,
    .normal-map-dock {
      transition: none;
    }
  }

  .canvas-host {
    width: 100%;
    height: 100%;
  }

  .texture-host {
    width: 100%;
    height: 100%;
  }

  .texture-host[hidden] {
    display: none;
  }

  .texture-tabs {
    flex: 0 0 auto;
    min-width: 0;
    font-size: 12px;
    user-select: none;

    --jolly-tab-line-fill: var(--color-divider);
    --jolly-tab-line-fill-hover: var(--color-text-muted);
  }

  .texture-tabs:not([variant="skew"]) {
    background: var(--color-bg-surface);
  }

  .texture-tabs[variant="line"] {
    position: relative;
    z-index: 4;
    padding-inline: 6px;
  }

  .texture-tabs:not([variant="line"])::part(tab) {
    min-height: var(--texture-tab-height);
  }

  .texture-add {
    --jolly-control-height: var(--texture-tab-height);
  }

  .texture-tabs:not([variant="line"])::part(list) {
    overflow-x: auto;
    scrollbar-width: thin;
  }

  .line-tabs-toggle.rail-btn {
    position: absolute;
    top: 0;
    width: 24px;
    height: var(--texture-tab-height);
  }

  .line-tabs-toggle .icon {
    width: 15px;
    height: 15px;
  }

  .line-tabs-toggle[aria-pressed="true"] {
    color: var(--color-accent);
  }

  .rail:has(> .line-tabs-toggle) {
    padding-top: calc(var(--texture-tab-height) + 8px);
  }

  .top-row {
    position: absolute;
    top: 8px;
    left: 50%;
    z-index: 2;
    box-sizing: border-box;
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
    justify-content: center;
    gap: 8px;
    width: max-content;
    max-width: calc(100% - 16px);
    pointer-events: none;
    transform: translateX(-50%);
  }

  :where(.top-row) > * {
    pointer-events: auto;
  }

  .tool-option-overlay {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: 6px;
    background: var(--color-bg-overlay);
    color: var(--color-text);
    font-size: 11px;
    user-select: none;
  }

  .overlay-toolbar .ink-trigger {
    padding: 0 4px 0 6px;
    gap: 4px;
  }

  .ink-trigger .tool-option-label {
    margin-inline-end: 4px;
  }

  .ink-trigger .icon:not(:last-child) {
    width: 14px;
    height: 14px;
  }

  .ink-current {
    color: var(--color-text);
  }

  .ink-trigger:hover .ink-current {
    color: var(--color-text-emphasis);
  }

  .ink-menu {
    font-size: 11px;
  }

  .ink-menu .ink-option {
    align-items: flex-start;
    padding: 6px 8px;
    gap: 8px;
  }

  .ink-menu .ink-option .icon {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
  }

  .ink-option-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    text-align: start;
  }

  .ink-menu .ink-option .ink-check {
    width: 12px;
    height: 12px;
    margin-inline-start: auto;
    padding-inline-start: 8px;
    box-sizing: content-box;
    align-self: center;
    visibility: hidden;
  }

  .ink-option[aria-checked="true"] .ink-check {
    visibility: visible;
  }

  .ink-option-description {
    color: var(--color-text-muted);
  }

  .brush-preview {
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--color-accent);
    box-shadow: 0 0 0 1px var(--color-bg-overlay), 0 0 0 2px var(--color-accent);
    transition: width 0.08s ease, height 0.08s ease;
  }

  .tool-option-label,
  .tool-option-value {
    text-box: trim-both cap alphabetic;
  }

  .tool-option-label {
    color: var(--color-text-muted);
  }

  .tool-option-value {
    width: 28px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .brush-size-slider {
    width: 100px;
    height: 14px;
    appearance: none;
    background: transparent;
    cursor: pointer;
  }

  .brush-size-slider:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 3px;
  }

  .brush-size-slider::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(
      to right,
      var(--color-accent) 0%,
      var(--color-accent) var(--fill),
      var(--color-border) var(--fill),
      var(--color-border) 100%
    );
  }

  .brush-size-slider::-webkit-slider-thumb {
    appearance: none;
    width: 14px;
    height: 14px;
    margin-top: -5px;
    border-radius: 50%;
    background: var(--color-accent);
    border: 2px solid var(--color-text-on-accent);
    cursor: pointer;
  }

  .brush-size-slider::-moz-range-track {
    height: 4px;
    border-radius: 2px;
    background: var(--color-border);
  }

  .brush-size-slider::-moz-range-progress {
    height: 4px;
    border-radius: 2px;
    background: var(--color-accent);
  }

  .brush-size-slider::-moz-range-thumb {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--color-accent);
    border: 2px solid var(--color-text-on-accent);
    cursor: pointer;
  }

  .overlay-toolbar {
    display: flex;
    align-items: center;
    padding: 4px;
    border-radius: 6px;
    background: var(--color-bg-overlay);
    color: var(--color-text);
    font-size: 11px;
    user-select: none;
  }

  .overlay-toolbar.bottom {
    position: absolute;
    bottom: 8px;
    left: 50%;
    z-index: 2;
    transform: translateX(-50%);
    box-sizing: border-box;
    width: max-content;
    max-width: calc(100% - 16px);
    flex-wrap: wrap;
    justify-content: center;
    gap: 4px;
  }

  .overlay-toolbar.bottom > * + * {
    margin-left: 0;
  }

  .toolbar-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    min-width: 0;
    gap: 4px;
  }

  .toolbar-group + .toolbar-group {
    padding-left: 4px;
    border-left: 1px solid var(--color-divider);
  }

  .overlay-toolbar > * + * {
    margin-left: 4px;
  }

  .overlay-toolbar .rail-btn {
    width: 26px;
    height: 26px;
  }

  .overlay-toolbar [part="texture-size-picker"] {
    margin-inline: calc((26px - var(--jolly-row-height, 20px)) / 2);
  }

  .overlay-toolbar .icon {
    width: 16px;
    height: 16px;
  }

  .overlay-toolbar .rail-btn.has-text {
    width: auto;
    padding: 0 4px 0 3px;
    gap: 1px;
  }

  .access-badge {
    display: inline-flex;
    align-items: center;
    height: 26px;
    padding: 0 6px;
    gap: 4px;
    color: var(--color-text-muted);
    white-space: nowrap;
  }

  .overlay-toolbar .rail-text {
    font-size: 8.5px;
    letter-spacing: -0.02em;
  }

  .overlay-toolbar .rail-count {
    right: -3px;
    bottom: -3px;
    min-width: 12px;
    height: 12px;
    padding: 0 2px;
    border-radius: 6px;
    font-size: 8px;
    line-height: 12px;
  }

  .overlay-toolbar :is([part="undo-button"], [part="redo-button"]) {
    --rail-count-bg: var(--jolly-tone-teal, var(--color-accent));
  }

  .overlay-toolbar :is([part="undo-button"], [part="redo-button"]):not(:disabled) {
    --jolly-icon-tone-strength: 100%;

    background: color-mix(
      in oklab,
      var(--jolly-tone-teal, var(--color-accent)) 12%,
      transparent
    );
  }

  .icon-with-badge {
    position: relative;
    display: flex;
    width: 16px;
    height: 16px;
  }

  .icon-badge {
    position: absolute;
    right: -3px;
    bottom: -3px;
    display: flex;
    width: 10px;
    height: 10px;
    align-items: center;
    justify-content: center;
    border-radius: 2px;
    background: var(--color-bg-overlay);
  }

  .overlay-toolbar .icon-badge .icon {
    width: 9px;
    height: 9px;
  }

  .top-row .tooltip {
    left: 50%;
    top: calc(100% + 8px);
    bottom: auto;
    transform: translateX(-50%);
  }

  .overlay-toolbar.bottom .tooltip {
    left: 50%;
    top: auto;
    bottom: calc(100% + 8px);
    transform: translateX(-50%);
  }

  .overlay-toolbar .overlay-menu-trigger {
    width: auto;
    padding: 0 4px;
    gap: 1px;
  }

  .overlay-toolbar .overlay-menu-trigger .icon:last-child {
    width: 10px;
    height: 10px;
    opacity: 0.7;
  }

  .overlay-menu {
    position: fixed;
    margin: 0;
    padding: 4px;
    border: 1px solid var(--color-divider);
    border-radius: 6px;
    background: var(--color-bg-overlay);
    color: inherit;
    inset: auto;
    overflow: visible;
    opacity: 0;
    transform: scale(0.96);
    transform-origin: var(--jolly-overlay-origin, center);
    will-change: transform;
    pointer-events: none;
    transition:
      opacity 90ms var(--jolly-easing-overlay, ease-out),
      transform 90ms var(--jolly-easing-overlay, ease-out),
      overlay 90ms allow-discrete,
      display 90ms allow-discrete;
  }

  .overlay-menu:popover-open {
    opacity: 1;
    transform: none;
    pointer-events: auto;
    transition-duration: 120ms;
  }

  @starting-style {
    .overlay-menu:popover-open {
      opacity: 0;
      transform: scale(0.96);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .overlay-menu {
      transition: none;
    }
  }

  .overlay-menu-option {
    display: flex;
    width: 100%;
    padding: 4px 8px;
    border: 0;
    border-radius: 4px;
    background: none;
    color: inherit;
    cursor: pointer;
    font: inherit;
    gap: 6px;
    align-items: center;
    white-space: nowrap;
  }

  .overlay-menu-option .icon {
    width: 14px;
    height: 14px;
  }

  .overlay-menu-option:hover,
  .overlay-menu-option:focus-visible {
    background: var(--color-divider);
    color: var(--color-text-emphasis);
  }

  .overlay-menu-option:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: -2px;
  }

  .overlay-menu-option[aria-disabled="true"] {
    cursor: default;
    opacity: 0.45;
  }

  .uv-state-caption {
    padding: 2px 8px;
    color: var(--color-text-muted);
    font-size: 0.85em;
  }

  .uv-state-tag {
    margin-inline-start: auto;
    padding-inline-start: 12px;
    color: var(--color-text-muted);
    font-size: 0.85em;
  }

  .view-options-menu .overlay-menu-option {
    box-sizing: border-box;
  }

  .view-options-menu input {
    margin: 0;
    accent-color: var(--color-accent);
  }

  .view-options-menu .overlay-menu-option:focus-within {
    background: var(--color-divider);
  }

  .view-options-divider {
    height: 1px;
    margin: 4px 0;
    background: var(--color-divider);
  }

  .view-options-menu .grid-size {
    --jolly-gutter-width: 0px;
    --jolly-field-inset-start: 0px;

    display: block;
    padding: 4px 8px;
  }

  .view-switch {
    display: flex;
    padding: 2px;
    border-radius: 5px;
    background: var(--color-divider);
    gap: 2px;
    flex-shrink: 0;
  }

  .view-option {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 8px 0 6px;
    gap: 4px;
    border: 0;
    border-radius: 4px;
    background: none;
    color: var(--color-text-muted);
    cursor: pointer;
    font: inherit;
  }

  .view-option:hover:not(:disabled, [aria-checked="true"]) {
    color: var(--color-text);
  }

  .view-option[aria-checked="true"] {
    background: var(--color-bg-control);
    color: var(--color-text-on-accent);
  }

  .overlay-toolbar .view-option .icon {
    width: 14px;
    height: 14px;
  }

  .view-option:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 1px;
  }

  @container pixel-stage (max-width: 420px) {
    .view-option > span {
      display: none;
    }

    .view-option {
      width: 26px;
      padding: 0;
      justify-content: center;
    }
  }

  .overlay-toolbar-divider {
    width: 1px;
    height: 18px;
    flex-shrink: 0;
    background: var(--color-divider);
  }

  .clipboard-status {
    align-self: center;
  }

  .clipboard-status,
  .drop-status {
    min-height: 1em;
    padding: 5px 8px;
    border-radius: 5px;
    background: var(--color-bg-overlay);
    color: var(--color-text);
    font-size: 11px;
    white-space: nowrap;
    pointer-events: none;
  }

  .clipboard-status:empty,
  .drop-status:empty {
    display: none;
  }

  .stage-busy {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    background: color-mix(in srgb, var(--color-bg-surface) 72%, transparent);
    color: var(--color-text);
    font-size: 12px;
  }

  .stage-busy jolly-spinner {
    --jolly-spinner-size: 22px;
    --jolly-spinner-color: var(--color-accent);
  }

  .rail-btn jolly-spinner {
    --jolly-spinner-size: 18px;
  }

  .texture-drop-overlay {
    position: absolute;
    z-index: 1;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border: 2px dashed var(--color-accent);
    background: color-mix(in srgb, var(--color-accent) 18%, transparent);
    color: var(--color-text);
    font-size: 12px;
    text-align: center;
    pointer-events: none;
  }

  .texture-drop-overlay .icon {
    width: 24px;
    height: 24px;
  }

  .drop-status {
    position: absolute;
    left: 50%;
    bottom: 44px;
    z-index: 2;
    transform: translateX(-50%);
  }

  .file-input {
    display: none;
  }
`;
