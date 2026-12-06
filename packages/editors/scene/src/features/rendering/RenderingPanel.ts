// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import { SubscriptionController } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/message";

// Import Internal Dependencies
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import type { DrawnMesh } from "../../scene/drawnMeshes.ts";
import {
  RenderCost,
  type RenderCostSuggestion
} from "./RenderCost.ts";

export class RenderingPanel extends LitElement {
  #meshes: DrawnMesh[] | null = null;
  #editing = new SubscriptionController<SceneEditing>(this, (editing) => {
    const repaint = (): void => this.requestUpdate();
    this.#measureAgain();

    return [
      editing.document.subscribe("change", repaint),
      editing.document.subscribe("reset", () => this.#measureAgain()),
      editing.live.subscribe("actorsChange", () => this.#measureAgain()),
      editing.access.subscribe(repaint)
    ];
  });

  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-row-gap, 4px);
      padding: var(--jolly-space-2, 8px);
      overflow: auto;
    }

    .summary,
    .suggestion {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--jolly-space-2, 8px);
    }

    table {
      border-collapse: collapse;
      font-variant-numeric: tabular-nums;
    }

    th,
    td {
      padding: 2px var(--jolly-space-1, 4px);
      text-align: end;
    }

    th:first-child,
    td:first-child {
      text-align: start;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 16ch;
    }

    th {
      color: var(--jolly-text-muted, inherit);
      font-weight: normal;
    }
  `;

  attach(
    editing: SceneEditing
  ): void {
    this.#editing.attach(editing);
  }

  override render(): TemplateResult | typeof nothing {
    const editing = this.#editing.current;
    if (editing === null) {
      return nothing;
    }

    this.#meshes ??= [...editing.live.drawnMeshes()];
    const cost = RenderCost.measure(editing.document.tree, this.#meshes);

    return html`
      <div class="summary">
        <span>${cost.meshes} meshes · ${cost.materials} materials</span>
        <jolly-button
          label="Measure again"
          title="Measure again once models and textures have loaded"
          @click=${() => this.#measureAgain()}
        ></jolly-button>
      </div>
      <jolly-message>
        Each mesh is one draw call in Play. Batching a folder or template draws the meshes
        that share a material and a geometry once. The editor never batches.
      </jolly-message>
      ${[...cost.suggestions()].map((group) => this.#renderSuggestion(editing, group))}
      ${cost.groups.length === 0 ? nothing : this.#renderGroups(cost)}
    `;
  }

  #measureAgain(): void {
    this.#meshes = null;
    this.requestUpdate();
  }

  #renderSuggestion(
    editing: SceneEditing,
    group: RenderCostSuggestion
  ): TemplateResult {
    const { id } = group;
    const node = editing.document.tree.node(id);

    return html`
      <div class="suggestion">
        <span>Batch ${group.name}: ${group.meshes} draws → ${group.batchedDraws}</span>
        <jolly-button
          label="Batch"
          ?disabled=${!editing.access.can("hierarchy", id)}
          @click=${() => editing.actions.changeRender(id, {
            ...node?.render,
            batch: true
          })}
        ></jolly-button>
      </div>
    `;
  }

  #renderGroups(
    cost: RenderCost
  ): TemplateResult {
    return html`
      <table>
        <thead>
          <tr>
            <th>Group</th>
            <th>Meshes</th>
            <th>Materials</th>
            <th>Batched</th>
          </tr>
        </thead>
        <tbody>
          ${cost.groups.map((group) => html`
            <tr>
              <td title=${group.name}>${group.name}</td>
              <td>${group.meshes}</td>
              <td>${group.materials}</td>
              <td>${group.batched ? group.batchedDraws : "—"}</td>
            </tr>
          `)}
        </tbody>
      </table>
    `;
  }
}

customElements.define("jolly-scene-rendering", RenderingPanel);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-scene-rendering": RenderingPanel;
  }
}
