// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import { SubscriptionController } from "@jolly-pixel/ui";
import { formatCount } from "@jolly-pixel/utils";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/figure";
import "@jolly-pixel/ui/elements/icon";

// Import Internal Dependencies
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import {
  RenderCost,
  type RenderCostSuggestion
} from "./RenderCost.ts";

// CONSTANTS
const kDrawCallsHint = "Viewport draw calls of the last frame, editor overlays included";
const kGroupsHint = "Visible source meshes before camera culling. Batch estimates count " +
  "shared geometry and material pairs; different layers, shadow flags or vertex layouts " +
  "can split a batch.";

export class RenderingPanel extends LitElement {
  #cost: RenderCost | null = null;
  #editing = new SubscriptionController<SceneEditing>(this, (editing) => {
    const repaint = (): void => this.requestUpdate();
    this.#measureAgain();

    return [
      editing.document.subscribe("change", () => this.#measureAgain()),
      editing.document.subscribe("reset", () => this.#measureAgain()),
      editing.live.subscribe("actorsChange", () => this.#measureAgain()),
      editing.live.subscribe("frameChange", repaint),
      editing.access.subscribe(repaint)
    ];
  });

  static override styles = css`
    :host {
      display: block;
      flex: 1 1 auto;
      min-height: 0;
      overflow: auto;
      font-variant-numeric: tabular-nums;
    }

    .columns {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      align-items: start;
      gap: var(--jolly-space-2, 8px) var(--jolly-space-3, 12px);
      padding: var(--jolly-space-1, 4px) var(--jolly-space-2, 8px);
    }

    h3 {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--jolly-space-2, 8px);
      min-height: var(--jolly-row-height, 20px);
      margin: 0 0 var(--jolly-space-1, 4px);
      color: var(--jolly-text-muted);
      font-size: inherit;
      font-weight: 600;
    }

    h3 small {
      font-size: inherit;
      font-weight: normal;
    }

    jolly-icon {
      --jolly-icon-size: 12px;

      vertical-align: -2px;
    }

    .figures {
      --jolly-figure-size: calc(var(--jolly-font-size, 11px) + 9px);

      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--jolly-space-2, 8px);
    }

    .suggestion {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto;
      align-items: center;
      gap: var(--jolly-space-2, 8px);
      min-height: var(--jolly-row-height, 20px);
      margin-block-end: var(--jolly-space-1, 4px);
      padding-inline-start: var(--jolly-space-1, 4px);
      border-radius: var(--jolly-radius-sm, 2px);
      background: var(--jolly-control-bg);
    }

    .suggestion span:first-child {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .saving {
      color: var(--jolly-tone-lime-fill, inherit);
      font-weight: 700;
    }

    .empty {
      margin: 0;
      color: var(--jolly-text-muted);
    }

    table {
      width: 100%;
      border-collapse: collapse;
    }

    th,
    td {
      height: var(--jolly-row-height, 20px);
      padding: 0 var(--jolly-space-1, 4px);
      text-align: end;
      border-block-end: 1px solid color-mix(in oklab, var(--jolly-text) 8%, transparent);
    }

    th:first-child,
    td:first-child {
      max-width: 16ch;
      overflow: hidden;
      padding-inline-start: 0;
      text-align: start;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    th {
      color: var(--jolly-text-muted);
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

    this.#cost ??= RenderCost.measure(editing.document.tree, [...editing.live.drawnMeshes()]);
    const cost = this.#cost;
    const suggestions = [...cost.suggestions()];

    return html`
      <div class="columns">
        <section aria-label="Last viewport frame">
          <h3>
            Last viewport frame
            <jolly-button
              icon="revert"
              title="Measure again once models and textures have loaded"
              @click=${() => this.#measureAgain()}
            >Measure again</jolly-button>
          </h3>
          <div class="figures">
            <jolly-figure
              data-figure="calls"
              label="Draw calls"
              value=${editing.live.drawCalls === null ? "—" : String(editing.live.drawCalls)}
              hint=${kDrawCallsHint}
            ></jolly-figure>
            <jolly-figure
              data-figure="batches"
              label="Batches"
              value=${String(editing.live.batchCount)}
            ></jolly-figure>
            <jolly-figure
              data-figure="meshes"
              label="Source meshes"
              value=${String(cost.meshes)}
            ></jolly-figure>
            <jolly-figure
              data-figure="materials"
              label="Materials"
              value=${String(cost.materials)}
            ></jolly-figure>
          </div>
        </section>
        <section aria-label="Batch suggestions">
          <h3>
            Suggestions
            ${suggestions.length === 0 ?
              nothing :
              html`<small>~${formatCount(cost.savedDraws, "draw")} to save</small>`}
          </h3>
          ${suggestions.length === 0 ?
            html`<p class="empty">Nothing to batch.</p>` :
            suggestions.map((group) => this.#renderSuggestion(editing, group))}
        </section>
        ${cost.groups.length === 0 ? nothing : this.#renderGroups(cost)}
      </div>
    `;
  }

  #measureAgain(): void {
    this.#cost = null;
    this.requestUpdate();
  }

  #renderSuggestion(
    editing: SceneEditing,
    group: RenderCostSuggestion
  ): TemplateResult {
    const { id } = group;
    const node = editing.document.tree.node(id);

    return html`
      <div class="suggestion" data-group=${id}>
        <span title=${group.name}>${group.name} · ${group.meshes} meshes → ~${group.batchedDraws}</span>
        <span class="saving">−${group.savedDraws}</span>
        <jolly-button
          label=${`Batch ${group.name}`}
          title=${`Batch the ${group.meshes} meshes of ${group.name}`}
          ?disabled=${!editing.access.can("hierarchy", id)}
          @click=${() => editing.actions.changeRender(id, {
            ...node?.render,
            batch: true
          })}
        >Batch</jolly-button>
      </div>
    `;
  }

  #renderGroups(
    cost: RenderCost
  ): TemplateResult {
    return html`
      <section aria-label="Groups">
        <h3 title=${kGroupsHint}>
          <span>Groups <jolly-icon name="info" aria-hidden="true"></jolly-icon></span>
          <small>before culling</small>
        </h3>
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
      </section>
    `;
  }
}

customElements.define("jolly-scene-rendering", RenderingPanel);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-scene-rendering": RenderingPanel;
  }
}
