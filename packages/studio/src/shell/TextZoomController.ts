// Import Third-party Dependencies
import {
  css,
  html,
  type LitElement,
  type TemplateResult
} from "lit";
import "@jolly-pixel/ui/elements/button";

// Import Internal Dependencies
import { TextZoom } from "./TextZoom.ts";

export interface TextZoomOptions {
  load(): TextZoom;
  save(zoom: TextZoom): void;
  scroller(): HTMLElement | null;
}

export const textZoomStyles = css`
  .text-zoom {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--jolly-space-1);
  }

  .zoom-level {
    width: 30px;
    padding: var(--jolly-space-1) 0;
    border: none;
    border-radius: var(--jolly-radius-sm);
    background: none;
    color: var(--jolly-text-muted);
    font: inherit;
    font-size: 10px;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
  }

  .zoom-level:hover {
    background: var(--jolly-control-bg-hover);
    color: var(--jolly-text);
  }

  .zoom-level:focus-visible {
    outline: 2px solid var(--jolly-focus-ring);
    outline-offset: -2px;
  }

  jolly-markdown {
    font-size: calc(1.25em * var(--text-zoom));

    --jolly-markdown-width: clamp(80ch, 75%, 110ch);
  }
`;

export class TextZoomController {
  #host: LitElement;
  #options: TextZoomOptions;

  constructor(
    host: LitElement,
    options: TextZoomOptions
  ) {
    this.#host = host;
    this.#options = options;
  }

  get style(): Record<string, string> {
    return {
      "--text-zoom": String(this.#options.load().percent / 100)
    };
  }

  render(): TemplateResult {
    const { larger, percent, smaller } = this.#options.load();

    return html`
      <div class="text-zoom" role="group" aria-label="Text size">
        <jolly-button
          icon="zoom-in"
          icon-only
          label="Larger text"
          title="Larger text"
          ?disabled=${larger === null}
          @click=${() => this.#zoomTo(larger)}
        ></jolly-button>
        <button
          class="zoom-level"
          type="button"
          aria-label="Reset text size, ${percent}%"
          title="Reset text size"
          @click=${() => this.#zoomTo(TextZoom.DEFAULT)}
        >${percent}%</button>
        <jolly-button
          icon="zoom-out"
          icon-only
          label="Smaller text"
          title="Smaller text"
          ?disabled=${smaller === null}
          @click=${() => this.#zoomTo(smaller)}
        ></jolly-button>
      </div>
    `;
  }

  async #zoomTo(
    zoom: TextZoom | null
  ): Promise<void> {
    const scroller = this.#options.scroller();
    if (zoom === null || scroller === null) {
      return;
    }

    const read = scroller.scrollTop / scroller.scrollHeight;
    this.#options.save(zoom);
    this.#host.requestUpdate();
    await this.#host.updateComplete;
    scroller.scrollTop = read * scroller.scrollHeight;
  }
}
