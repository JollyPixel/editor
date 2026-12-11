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
import { SCENE_PREFERENCES } from "../../../preferences.ts";

export interface SceneViewBarEditing {
  preferences: SceneEditing["preferences"];
  shortcuts: Pick<SceneEditing["shortcuts"], "label" | "subscribe">;
}

interface ViewToggle {
  field: "grid" | "axes" | "colliders" | "snap";
  icon: string;
  label: string;
  disabled?: boolean;
}

export class SceneViewBar extends LitElement {
  #editing = new SubscriptionController<SceneViewBarEditing>(this, (editing) => {
    const repaint = (): void => this.requestUpdate();

    return [
      editing.shortcuts.subscribe(repaint),
      editing.preferences.watch(SCENE_PREFERENCES, repaint)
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
      <div class="group" role="group" aria-label="Physics">
        ${this.#toggle(editing, {
          field: "colliders",
          icon: "actor-rigid-body",
          label: "Colliders"
        })}
      </div>
      <span class="separator" role="separator" aria-orientation="vertical"></span>
      <div class="group" role="group" aria-label="Snapping">
        ${this.#toggle(editing, {
          field: "snap",
          icon: "view-snap",
          label: editing.shortcuts.label("Snap", "gizmo.snap")
        })}
      </div>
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
