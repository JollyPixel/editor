// Import Third-party Dependencies
import {
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import { customElement, state } from "lit/decorators.js";
import type {
  FormDialogFrame,
  JollyChangeDetail
} from "@jolly-pixel/ui";
import { FormDialog } from "@jolly-pixel/ui/elements/dialog";
import "@jolly-pixel/ui/elements/checkbox";
import "@jolly-pixel/ui/elements/icon";

// Import Internal Dependencies
import type { AssetDeletion } from "../../../catalog/AssetDeletion.ts";
import { AssetOccupancy } from "../../../catalog/AssetOccupancy.ts";

export interface AssetDeleteRequest {
  deletion: AssetDeletion;
  occupancy: AssetOccupancy;
}

export interface AssetDeleteConfirmation {
  companions: boolean;
}

@customElement("asset-delete-dialog")
export class AssetDeleteDialog extends FormDialog<
  AssetDeleteRequest,
  AssetDeleteConfirmation
> {
  static override styles = css`
    ul {
      padding-inline-start: var(--jolly-space-4, 16px);
    }

    .occupied {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-1, 4px);
      color: var(--jolly-warning);
    }

    .occupied jolly-icon {
      flex: 0 0 auto;
    }

    jolly-checkbox {
      --jolly-label-max-width: none;
    }
  `;

  @state()
  declare _deletion: AssetDeletion | null;

  @state()
  declare _companions: boolean;

  #occupancy = AssetOccupancy.EMPTY;

  constructor() {
    super();
    this._deletion = null;
    this._companions = true;
  }

  protected get frame(): FormDialogFrame {
    const deletion = this._deletion;
    const dependents = this.#dependents;

    return {
      heading: formatHeading(deletion),
      icon: "trash",
      intent: "danger",
      message: formatMessage(deletion, dependents),
      actions: [
        {
          value: "confirm",
          label: dependents.length > 0 ? "Delete anyway" : "Delete",
          variant: "danger"
        }
      ],
      focus: "cancel"
    };
  }

  protected reset(
    request: AssetDeleteRequest
  ): void {
    this.#occupancy = request.occupancy;
    this._deletion = request.deletion;
    this._companions = true;
  }

  protected result(): AssetDeleteConfirmation {
    return {
      companions: this._companions
    };
  }

  protected override renderFields(): TemplateResult {
    const deletion = this._deletion;
    const dependents = this.#dependents;
    const companions = deletion?.companions.map(
      (companion) => companion.path.toString()
    ) ?? [];
    const occupied = this.#occupancy.removalWarning(
      deletion?.removals(this._companions).map((asset) => asset.id) ?? []
    );

    return html`
      ${dependents.length > 0 ? html`
        <ul>${dependents.map((dependent) => html`<li>${dependent}</li>`)}</ul>
      ` : nothing}
      ${companions.length > 0 ? html`
        <jolly-checkbox
          label=${formatCompanionLabel(companions)}
          align="end"
          clickable-background
          .value=${this._companions}
          @jolly-change=${this.#onCompanionsChange}
        ></jolly-checkbox>
        <ul>${companions.map((companion) => html`<li>${companion}</li>`)}</ul>
      ` : nothing}
      ${occupied === null ? nothing : html`
        <p class="occupied">
          <jolly-icon name="warning"></jolly-icon>
          ${occupied}
        </p>
      `}
    `;
  }

  get #dependents(): readonly string[] {
    return this._deletion?.dependents(this._companions) ?? [];
  }

  #onCompanionsChange(
    event: CustomEvent<JollyChangeDetail<boolean>>
  ): void {
    this._companions = event.detail.value;
  }
}

function formatHeading(
  deletion: AssetDeletion | null
): string {
  const [target] = deletion?.targets ?? [];
  if (deletion === null || target === undefined) {
    return "";
  }
  if (deletion.targets.length > 1) {
    return `Delete ${deletion.targets.length} items?`;
  }

  return target.type === "folder" ?
    `Delete folder "${target.path.name}"?` :
    `Delete "${target.path.name}"?`;
}

function formatMessage(
  deletion: AssetDeletion | null,
  dependents: readonly string[]
): string {
  if (deletion === null) {
    return "";
  }

  const [target] = deletion.targets;
  const single = deletion.targets.length === 1 && target?.type === "asset";
  const scope = single ?
    "This asset will be deleted." :
    `${deletion.assets.length} assets will be deleted.`;
  if (dependents.length === 0) {
    return `${scope} This cannot be undone.`;
  }

  return single ?
    `${scope} These assets still reference it:` :
    `${scope} These assets still reference them:`;
}

function formatCompanionLabel(
  companions: readonly string[]
): string {
  return companions.length === 1 ?
    "Also delete its companion" :
    `Also delete ${companions.length} companions`;
}

declare global {
  interface HTMLElementTagNameMap {
    "asset-delete-dialog": AssetDeleteDialog;
  }
}
