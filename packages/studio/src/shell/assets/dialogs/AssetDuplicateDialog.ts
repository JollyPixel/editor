// Import Third-party Dependencies
import {
  css,
  html,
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

// Import Internal Dependencies
import type { AssetKindSet } from "../../../catalog/AssetKindSet.ts";
import type { AssetLeafData } from "../../../catalog/AssetTreeModel.ts";

// CONSTANTS
const kTreatments: JollyOption<CompanionTreatment>[] = [
  {
    value: "copy",
    label: "Copy"
  },
  {
    value: "reuse",
    label: "Reuse"
  }
];

type CompanionTreatment = "copy" | "reuse";

interface CompanionPick {
  readonly companion: AssetLeafData;
  readonly label: string;
  readonly treatment: CompanionTreatment;
}

export interface AssetDuplicateRequest {
  asset: AssetLeafData;
  companions: readonly AssetLeafData[];
  kinds: Pick<AssetKindSet, "kindLabel">;
}

@customElement("asset-duplicate-dialog")
export class AssetDuplicateDialog extends FormDialog<
  AssetDuplicateRequest,
  readonly string[]
> {
  static override styles = css`
    jolly-fields {
      --jolly-label-width: 96px;
    }
  `;

  @state()
  declare _name: string;

  @state()
  declare _picks: readonly CompanionPick[];

  constructor() {
    super();
    this._name = "";
    this._picks = [];
  }

  protected get frame(): FormDialogFrame {
    return {
      heading: `Duplicate "${this._name}"`,
      icon: "duplicate",
      message: "Edits to a reused asset show in both.",
      actions: [
        {
          value: "confirm",
          label: "Duplicate"
        }
      ]
    };
  }

  protected reset(
    request: AssetDuplicateRequest
  ): void {
    this._name = request.asset.path.name;
    this._picks = request.companions.map((companion) => {
      return {
        companion,
        label: request.kinds.kindLabel(companion.kind),
        treatment: "copy"
      };
    });
  }

  protected result(): readonly string[] {
    return this._picks
      .filter((pick) => pick.treatment === "copy")
      .map((pick) => pick.companion.id);
  }

  protected override renderFields(): TemplateResult {
    return html`
      <jolly-fields>
        ${this._picks.map((pick) => html`
          <jolly-button-group
            label=${pick.label}
            title=${pick.companion.path.name}
            .options=${kTreatments}
            .value=${pick.treatment}
            @jolly-change=${(event: CustomEvent<JollyChangeDetail<CompanionTreatment>>) => {
              this._picks = this._picks.map((current) => (
                current === pick ?
                  { ...pick, treatment: event.detail.value } :
                  current
              ));
            }}
          ></jolly-button-group>
        `)}
      </jolly-fields>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "asset-duplicate-dialog": AssetDuplicateDialog;
  }
}
