// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import { EDITOR_TOOLBAR_VIEW_STYLES } from "@jolly-pixel/editor.host/ui";
import { SubscriptionController } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";

// Import Internal Dependencies
import "../../../app/sceneIcons.ts";
import type { SceneEditing } from "../../../editing/SceneEditing.ts";
import {
  SCENE_PREFERENCES,
  type ScenePreferences
} from "../../../preferences.ts";

export interface SceneViewBarEditing {
  preferences: SceneEditing["preferences"];
  shortcuts: Pick<SceneEditing["shortcuts"], "label" | "subscribe">;
  preview: Pick<
    SceneEditing["preview"],
    "running" | "paused" | "playing" | "play" | "pause" | "stop" | "subscribe"
  >;
}

interface ViewToggle {
  field: "grid" | "axes" | "colliders" | "highlights";
  icon: string;
  label: string;
  disabled?: boolean;
}

// CONSTANTS
const kSnapSettings = [
  "snapTo",
  "snapMove",
  "snapRotate",
  "snapScale"
] as const satisfies readonly (keyof ScenePreferences)[];

export class SceneViewBar extends LitElement {
  #editing = new SubscriptionController<SceneViewBarEditing>(this, (editing) => {
    const repaint = (): void => this.requestUpdate();

    return [
      editing.shortcuts.subscribe(repaint),
      editing.preferences.watch(SCENE_PREFERENCES, repaint),
      editing.preview.subscribe("change", repaint)
    ];
  });

  static override styles = [
    EDITOR_TOOLBAR_VIEW_STYLES,
    css`
      :host {
        display: flex;
        align-items: center;
      }
    `
  ];

  attach(
    editing: SceneViewBarEditing
  ): void {
    this.#editing.attach(editing);
  }

  override render(): TemplateResult | typeof nothing {
    const editing = this.#editing.current;
    if (editing === null) {
      return nothing;
    }
    const { grid } = editing.preferences.values(SCENE_PREFERENCES);
    const { preview } = editing;
    let playLabel = "Play preview";
    if (preview.playing) {
      playLabel = "Pause preview";
    }
    else if (preview.paused) {
      playLabel = "Resume preview";
    }

    return html`
      <div class="group" role="group" aria-label="Grid">
        ${this.#toggle(editing, {
          field: "grid",
          icon: "view-grid",
          label: "Grid"
        })}
        ${this.#toggle(editing, {
          field: "axes",
          icon: "view-axes",
          label: "Grid axes",
          disabled: !grid
        })}
      </div>
      <span class="separator" role="separator" aria-orientation="vertical"></span>
      <div class="group" role="group" aria-label="Overlays">
        ${this.#toggle(editing, {
          field: "colliders",
          icon: "actor-rigid-body",
          label: "Colliders"
        })}
        ${this.#toggle(editing, {
          field: "highlights",
          icon: "view-highlights",
          label: "Selection highlights"
        })}
      </div>
      <span class="separator" role="separator" aria-orientation="vertical"></span>
      <div class="group" role="group" aria-label="Preview">
        <jolly-button
          data-tool="preview-play"
          icon=${preview.playing ? "pause" : "play"}
          icon-only
          label=${playLabel}
          title=${playLabel}
          @click=${() => (preview.playing ? preview.pause() : preview.play())}
        ></jolly-button>
        <jolly-button
          data-tool="preview-stop"
          icon="stop"
          icon-only
          label="Stop preview"
          title="Stop preview"
          ?disabled=${!preview.running}
          @click=${() => preview.stop()}
        ></jolly-button>
      </div>
      <span class="separator" role="separator" aria-orientation="vertical"></span>
      <jolly-editor-snap-control
        label=${editing.shortcuts.label("Snap", "gizmo.snap")}
        .preferences=${editing.preferences}
        .scope=${SCENE_PREFERENCES}
        .settings=${kSnapSettings}
      ></jolly-editor-snap-control>
    `;
  }

  #toggle(
    editing: SceneViewBarEditing,
    toggle: ViewToggle
  ): TemplateResult {
    const {
      field,
      icon,
      label,
      disabled = false
    } = toggle;
    const { preferences } = editing;
    const active = preferences.values(SCENE_PREFERENCES)[field];

    return html`
      <jolly-button
        data-tool=${field}
        icon=${icon}
        icon-only
        label=${label}
        title=${label}
        .pressed=${active}
        ?disabled=${disabled}
        @click=${() => preferences.update(SCENE_PREFERENCES, {
          [field]: !active
        })}
      ></jolly-button>
    `;
  }
}

customElements.define("jolly-scene-view-bar", SceneViewBar);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-scene-view-bar": SceneViewBar;
  }
}
