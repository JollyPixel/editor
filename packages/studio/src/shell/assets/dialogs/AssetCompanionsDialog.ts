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
  query,
  state
} from "lit/decorators.js";
import {
  DialogRequest,
  type Button,
  type Dialog,
  type JollyChangeDetail,
  type JollyOption
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/button-group";
import "@jolly-pixel/ui/elements/dialog";
import "@jolly-pixel/ui/elements/fields";
import "@jolly-pixel/ui/elements/select";

// Import Internal Dependencies
import {
  newAssetName,
  type AssetKindEntry
} from "../../../catalog/AssetKindSet.ts";
import type {
  CompanionChoice,
  CompanionLinks,
  CompanionSlot
} from "../../../catalog/CompanionChoice.ts";

// CONSTANTS
const kSources: JollyOption<CompanionSource>[] = [
  {
    value: "new",
    label: "New"
  },
  {
    value: "existing",
    label: "Existing"
  }
];

type CompanionSource = "new" | "existing";

interface CompanionPick {
  readonly slot: CompanionSlot;
  readonly source: CompanionSource;
  readonly assetId: string;
}

@customElement("asset-companions-dialog")
export class AssetCompanionsDialog extends LitElement {
  static override styles = css`
    p {
      margin: 0 0 var(--jolly-space-2, 8px);
    }

    jolly-fields {
      --jolly-label-width: 96px;
    }
  `;

  @state()
  declare _owner: AssetKindEntry | null;

  @state()
  declare _picks: readonly CompanionPick[];

  @query("jolly-dialog")
  declare _dialog: Dialog;

  @query("jolly-button[data-action=confirm]")
  declare _confirmButton: Button;

  #request = new DialogRequest<CompanionLinks>(this, {
    dialog: () => this._dialog,
    focus: () => this._confirmButton
  });

  constructor() {
    super();
    this._owner = null;
    this._picks = [];
  }

  open(
    choice: CompanionChoice
  ): Promise<CompanionLinks | null> {
    this._owner = choice.owner;
    this._picks = choice.slots.map((slot) => {
      return {
        slot,
        source: "new",
        assetId: slot.candidates[0]?.id ?? ""
      };
    });

    return this.#request.open();
  }

  override render(): TemplateResult {
    const owner = this._owner;

    return html`
      <jolly-dialog
        heading=${owner === null ? "" : newAssetName(owner)}
        icon=${owner?.icon ?? "file"}
      >
        <p>Create a new asset, or use an existing one of the project.</p>
        <jolly-fields>
          ${this._picks.map((pick) => this.#renderPick(pick))}
        </jolly-fields>
        <jolly-button
          slot="actions"
          data-action="cancel"
          @click=${this.#cancel}
        >Cancel</jolly-button>
        <jolly-button
          slot="actions"
          variant="accent"
          data-action="confirm"
          @click=${this.#confirm}
        >Create</jolly-button>
      </jolly-dialog>
    `;
  }

  #renderPick(
    pick: CompanionPick
  ): TemplateResult {
    const { entry, candidates } = pick.slot;
    const options: JollyOption<string>[] = candidates.map((record) => {
      return {
        value: record.id,
        label: record.path
      };
    });

    return html`
      <jolly-button-group
        label=${entry.label}
        .options=${kSources}
        .value=${pick.source}
        @jolly-change=${(event: CustomEvent<JollyChangeDetail<CompanionSource>>) => {
          this.#update(pick, { source: event.detail.value });
        }}
      ></jolly-button-group>
      ${pick.source === "existing" ? html`
        <jolly-select
          label="Asset"
          .options=${options}
          .value=${pick.assetId}
          @jolly-change=${(event: CustomEvent<JollyChangeDetail<string>>) => {
            this.#update(pick, { assetId: event.detail.value });
          }}
        ></jolly-select>
      ` : nothing}
    `;
  }

  #update(
    pick: CompanionPick,
    change: Partial<Pick<CompanionPick, "source" | "assetId">>
  ): void {
    this._picks = this._picks.map(
      (current) => (current === pick ? { ...pick, ...change } : current)
    );
  }

  #confirm(): void {
    this.#request.confirm(Object.fromEntries(
      this._picks
        .filter((pick) => pick.source === "existing")
        .map((pick) => [pick.slot.entry.kind, pick.assetId])
    ));
  }

  #cancel(): void {
    this.#request.cancel();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "asset-companions-dialog": AssetCompanionsDialog;
  }
}
