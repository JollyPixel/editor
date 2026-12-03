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
  JollyChangeDetail,
  JollyOption
} from "@jolly-pixel/ui";
import { FormDialog } from "@jolly-pixel/ui/elements/dialog";
import "@jolly-pixel/ui/elements/button-group";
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
export class AssetCompanionsDialog extends FormDialog<
  CompanionChoice,
  CompanionLinks
> {
  static override styles = css`
    jolly-fields {
      --jolly-label-width: 96px;
    }
  `;

  @state()
  declare _owner: AssetKindEntry | null;

  @state()
  declare _picks: readonly CompanionPick[];

  constructor() {
    super();
    this._owner = null;
    this._picks = [];
  }

  protected get frame(): FormDialogFrame {
    const owner = this._owner;

    return {
      heading: owner === null ? "" : newAssetName(owner),
      icon: owner?.icon ?? "file",
      message: "Create a new asset, or use an existing one of the project.",
      actions: [
        {
          value: "confirm",
          label: "Create"
        }
      ]
    };
  }

  protected reset(
    choice: CompanionChoice
  ): void {
    this._owner = choice.owner;
    this._picks = choice.slots.map((slot) => {
      return {
        slot,
        source: "new",
        assetId: slot.candidates[0]?.id ?? ""
      };
    });
  }

  protected result(): CompanionLinks {
    return Object.fromEntries(
      this._picks
        .filter((pick) => pick.source === "existing")
        .map((pick) => [pick.slot.entry.kind, pick.assetId])
    );
  }

  protected override renderFields(): TemplateResult {
    return html`
      <jolly-fields>
        ${this._picks.map((pick) => this.#renderPick(pick))}
      </jolly-fields>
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
}

declare global {
  interface HTMLElementTagNameMap {
    "asset-companions-dialog": AssetCompanionsDialog;
  }
}
