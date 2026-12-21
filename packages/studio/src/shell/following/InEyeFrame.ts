// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  query
} from "lit/decorators.js";
import "@jolly-pixel/ui/elements/avatar";
import "@jolly-pixel/ui/elements/button";
import { personKey } from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import type { InEyeView } from "./InEye.ts";

// CONSTANTS
const kPulseMs = 320;
const kPulse: Keyframe[] = [
  { transform: "translateX(-50%) scale(1)" },
  { transform: "translateX(-50%) scale(1.08)" },
  { transform: "translateX(-50%) scale(1)" }
];

@customElement("studio-in-eye")
export class InEyeFrame extends LitElement {
  static override styles = css`
    :host {
      position: fixed;
      z-index: 1000;
      inset: 0;
      pointer-events: none;
    }

    .frame {
      position: absolute;
      inset: 0;
      border: 3px solid var(--in-eye-color);
      border-radius: var(--jolly-radius-md);
    }

    .pill {
      display: flex;
      position: absolute;
      top: 0;
      left: 50%;
      align-items: center;
      gap: var(--jolly-space-2);
      max-width: min(90vw, 640px);
      padding: var(--jolly-space-1) var(--jolly-space-2) var(--jolly-space-1) var(--jolly-space-3);
      transform: translateX(-50%);
      border-radius: 0 0 var(--jolly-radius-md) var(--jolly-radius-md);
      background: var(--in-eye-color);
      box-shadow: var(--jolly-shadow-overlay);
      color: var(--in-eye-ink, #fff);
      white-space: nowrap;
      pointer-events: auto;
      app-region: no-drag;

      --jolly-control-height: 22px;
    }

    jolly-avatar {
      flex: 0 0 auto;
      width: 20px;
      height: 20px;
    }

    .who {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .status {
      opacity: 0.85;
    }

    kbd {
      margin-inline-start: var(--jolly-space-1);
      font: inherit;
      opacity: 0.7;
    }
  `;

  @property({ attribute: false })
  declare view: InEyeView | null;

  @query(".pill")
  declare _pill: HTMLElement | null;

  constructor() {
    super();
    this.view = null;
  }

  pulse(): void {
    this._pill?.animate(kPulse, kPulseMs);
  }

  override render(): TemplateResult | typeof nothing {
    const { view } = this;
    if (view === null) {
      return nothing;
    }

    const { peer, through, status } = view;

    return html`
      <div class="frame" style="--in-eye-color: ${peer.color}"></div>
      <div
        class="pill"
        role="status"
        style="--in-eye-color: ${peer.color}"
      >
        <jolly-avatar
          peer-id=${personKey(peer)}
          color=${peer.color}
          image=${peer.avatar ?? ""}
        ></jolly-avatar>
        <span class="who">
          Watching <b>${peer.displayName}</b>${through === null ?
            nothing :
            html` → <b>${through.displayName}</b>`}
          ${status === null ? nothing : html`
            <span class="status">· ${status}</span>
          `}
        </span>
        <jolly-button @click=${this.#stop}>Stop<kbd>Esc</kbd></jolly-button>
      </div>
    `;
  }

  readonly #stop = (): void => {
    this.dispatchEvent(new CustomEvent("in-eye-stop", {
      bubbles: true,
      composed: true
    }));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-in-eye": InEyeFrame;
  }

  interface HTMLElementEventMap {
    "in-eye-stop": CustomEvent;
  }
}
