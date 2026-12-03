// Import Third-party Dependencies
import {
  html,
  css,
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
import "@jolly-pixel/ui/elements/text";
import "@jolly-pixel/ui/elements/fields";

// Import Internal Dependencies
import "../layerIcons.ts";

// CONSTANTS
const kOptions: JollyOption<AddKind>[] = [
  { value: "voxel-layer", label: "Voxel" },
  { value: "object-layer", label: "Objects" },
  { value: "object", label: "Object" }
];

export type AddKind = "voxel-layer" | "object-layer" | "object";

export interface AddLayerContext {
  canAddObject: boolean;
  defaultKind: AddKind;
  defaultName: Record<AddKind, string>;
}

export interface AddLayerResult {
  kind: AddKind;
  name: string;
}

@customElement("add-layer-dialog")
export class AddLayerDialog extends FormDialog<
  AddLayerContext,
  AddLayerResult
> {
  static override styles = css`
    jolly-fields {
      --jolly-label-width: 70px;
    }
  `;

  @state()
  private declare _kind: AddKind;

  @state()
  private declare _name: string;

  @state()
  private declare _canAddObject: boolean;

  #defaultName: Record<AddKind, string> = {
    "voxel-layer": "Layer",
    "object-layer": "Objects",
    object: "Object"
  };
  #nameEdited = false;

  constructor() {
    super();
    this._kind = "voxel-layer";
    this._name = "";
    this._canAddObject = false;
  }

  protected get frame(): FormDialogFrame {
    return {
      heading: "New",
      icon: "layers",
      actions: [
        {
          value: "confirm",
          label: "Create",
          disabled: this._name.trim() === ""
        }
      ]
    };
  }

  protected reset(
    context: AddLayerContext
  ): void {
    this.#defaultName = context.defaultName;
    this._canAddObject = context.canAddObject;
    this._kind = context.canAddObject || context.defaultKind !== "object"
      ? context.defaultKind
      : "voxel-layer";
    this._name = this.#defaultName[this._kind];
    this.#nameEdited = false;
  }

  protected result(): AddLayerResult {
    return {
      kind: this._kind,
      name: this._name.trim()
    };
  }

  protected override focusTarget(): HTMLElement | null {
    return this.renderRoot.querySelector("jolly-button-group");
  }

  protected override renderFields(): TemplateResult {
    return html`
      <jolly-fields>
        <jolly-button-group
          label="Kind"
          .options=${this.#options()}
          .value=${this._kind}
          @jolly-change=${this.#onKindChange}
        ></jolly-button-group>
        <jolly-text
          label="Name"
          .value=${this._name}
          @jolly-input=${this.#onNameChange}
          @jolly-change=${this.#onNameChange}
        ></jolly-text>
      </jolly-fields>
    `;
  }

  #options(): JollyOption<AddKind>[] {
    return this._canAddObject ?
      kOptions :
      kOptions.filter((option) => option.value !== "object");
  }

  #onKindChange(
    event: CustomEvent<JollyChangeDetail<AddKind>>
  ): void {
    this._kind = event.detail.value;
    if (!this.#nameEdited) {
      this._name = this.#defaultName[this._kind];
    }
  }

  #onNameChange(
    event: CustomEvent<JollyChangeDetail<string>>
  ): void {
    this.#nameEdited = true;
    this._name = event.detail.value;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "add-layer-dialog": AddLayerDialog;
  }
}
