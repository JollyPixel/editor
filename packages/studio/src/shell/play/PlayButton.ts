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
import {
  AssetPath,
  type AssetRecordData
} from "@jolly-pixel/asset";
import type { ContextMenuEntry } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/icon";

// Import Internal Dependencies
import {
  PLAY_CHANGE,
  type StudioPlay
} from "../../play/StudioPlay.ts";
import { GAME_SECTION } from "../settings/SettingsSections.ts";
import { SettingsOpenEvent } from "../settings/SettingsOpenEvent.ts";

@customElement("studio-play-button")
export class PlayButton extends LitElement {
  static override styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      border-radius: var(--jolly-radius-md, 6px);
      overflow: hidden;
    }

    :host([hidden]) {
      display: none;
    }

    jolly-button {
      --jolly-radius-sm: 0;
      --jolly-control-height: 24px;
    }

    [data-action="play"] {
      width: 76px;
      font-weight: 600;
    }

    [data-action="play-menu"] {
      --jolly-icon-button-size: 20px;
    }

    [data-action="play-menu"] jolly-icon {
      --jolly-icon-size: 10px;

      rotate: 90deg;
      opacity: 0.7;
    }

    [data-action="play-menu"]:hover jolly-icon {
      opacity: 1;
    }
  `;

  @property({ attribute: false })
  declare play: StudioPlay | null;

  @property({ type: Boolean })
  declare pending: boolean;

  @query("jolly-context-menu")
  declare _menu: HTMLElementTagNameMap["jolly-context-menu"] | null;

  #listening: AbortController | null = null;

  constructor() {
    super();
    this.play = null;
    this.pending = false;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#listening?.abort();
    this.#listening = null;
  }

  protected override willUpdate(
    changed: Map<string, unknown>
  ): void {
    if (changed.has("play") || this.#listening === null) {
      this.#listening?.abort();
      this.#listening = new AbortController();
      this.play?.addEventListener(
        PLAY_CHANGE,
        () => this.requestUpdate(),
        { signal: this.#listening.signal }
      );
    }
    this.hidden = !this.pending && this.#target() === null;
  }

  override render(): TemplateResult | typeof nothing {
    if (this.pending) {
      return pendingButtons();
    }

    const play = this.play;
    const target = this.#target();
    if (play === null || target === null) {
      return nothing;
    }

    return html`
      <jolly-button
        data-action="play"
        variant="success"
        title=${`Play ${sceneName(target)} (F5)`}
        @click=${() => play.play("game")}
      >
        <jolly-icon name="play"></jolly-icon>
        <span>Play</span>
      </jolly-button>
      <jolly-button
        data-action="play-menu"
        variant="success"
        icon-only
        label="Play options"
        aria-haspopup="menu"
        title="Play options"
        @click=${this.#openMenu}
        @pointerenter=${this.#onMenuTriggerEnter}
        @pointerleave=${this.#onMenuTriggerLeave}
      >
        <jolly-icon name="chevron"></jolly-icon>
      </jolly-button>
      <jolly-context-menu
        label="Play"
        align="end"
        hover
        .items=${playMenu(play.defaultScene, play.currentScene)}
        @jolly-context-action=${this.#onAction}
      ></jolly-context-menu>
    `;
  }

  #target(): AssetRecordData | null {
    return this.play?.defaultScene ?? this.play?.currentScene ?? null;
  }

  readonly #openMenu = (
    event: MouseEvent
  ): void => {
    if (event.currentTarget instanceof HTMLElement) {
      this._menu?.openBelow(event.currentTarget);
    }
  };

  readonly #onMenuTriggerEnter = (
    event: PointerEvent
  ): void => {
    this._menu?.onTriggerPointerEnter(event);
  };

  readonly #onMenuTriggerLeave = (
    event: PointerEvent
  ): void => {
    this._menu?.onTriggerPointerLeave(event);
  };

  readonly #onAction = (
    event: HTMLElementEventMap["jolly-context-action"]
  ): void => {
    switch (event.detail.id) {
      case "game":
      case "scene":
        this.play?.play(event.detail.id);
        break;
      case "profile":
        this.play?.play("game", { profile: true });
        break;
      case "settings":
        this.dispatchEvent(new SettingsOpenEvent(GAME_SECTION));
        break;
    }
  };
}

function pendingButtons(): TemplateResult {
  return html`
    <jolly-button data-action="play" variant="success" disabled>
      <jolly-icon name="play"></jolly-icon>
      <span>Play</span>
    </jolly-button>
    <jolly-button
      data-action="play-menu"
      variant="success"
      icon-only
      label="Play options"
      disabled
    >
      <jolly-icon name="chevron"></jolly-icon>
    </jolly-button>
  `;
}

function playMenu(
  defaultScene: AssetRecordData | null,
  currentScene: AssetRecordData | null
): ContextMenuEntry[] {
  return [
    {
      id: "game",
      label: defaultScene === null ?
        "Play game (F5)" :
        `Play ${sceneName(defaultScene)} (F5)`,
      icon: "play",
      disabled: defaultScene === null
    },
    {
      id: "scene",
      label: "Play current scene (Ctrl+F5)",
      icon: "play",
      disabled: currentScene === null
    },
    {
      id: "profile",
      label: "Play with profiler",
      icon: "bug",
      disabled: defaultScene === null && currentScene === null
    },
    "separator",
    {
      id: "settings",
      label: "Set default scene…",
      icon: "settings"
    }
  ];
}

function sceneName(
  record: AssetRecordData
): string {
  return new AssetPath(record.path).name;
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-play-button": PlayButton;
  }
}
