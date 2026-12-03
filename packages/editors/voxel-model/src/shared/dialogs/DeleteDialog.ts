// Import Third-party Dependencies
import {
  html,
  nothing,
  type TemplateResult
} from "lit";
import { state } from "lit/decorators.js";
import type {
  FormDialogFrame,
  JollyChangeDetail
} from "@jolly-pixel/ui";
import { FormDialog } from "@jolly-pixel/ui/elements/dialog";
import "@jolly-pixel/ui/elements/checkbox";

// CONSTANTS
const kChildrenLabel = "Delete children too";

export interface DeleteContext {
  heading: string;
  hasChildren: boolean;
  childrenLabel?: string;
  /**
   * What the deletion affects beyond the deleted row.
   */
  message?: string;
}

export interface DeleteResult {
  deleteChildren: boolean;
}

export class DeleteDialog extends FormDialog<
  DeleteContext,
  DeleteResult
> {
  @state()
  declare private context: DeleteContext;

  @state()
  declare private deleteChildren: boolean;

  constructor() {
    super();
    this.context = {
      heading: "",
      hasChildren: false
    };
    this.deleteChildren = true;
  }

  protected get frame(): FormDialogFrame {
    return {
      heading: this.context.heading,
      icon: "trash",
      intent: "danger",
      message: this.context.message,
      actions: [
        {
          value: "confirm",
          label: "Delete",
          variant: "danger"
        }
      ],
      focus: "cancel"
    };
  }

  protected reset(
    context: DeleteContext
  ): void {
    this.context = context;
    this.deleteChildren = true;
  }

  protected result(): DeleteResult {
    return {
      deleteChildren: this.context.hasChildren && this.deleteChildren
    };
  }

  protected override renderFields(): TemplateResult {
    const {
      hasChildren,
      childrenLabel = kChildrenLabel
    } = this.context;

    return html`
      ${hasChildren ?
        html`
          <jolly-checkbox
            label=${childrenLabel}
            .value=${this.deleteChildren}
            @jolly-change=${this.#onDeleteChildren}
          ></jolly-checkbox>
        ` :
        nothing}
    `;
  }

  #onDeleteChildren(
    event: CustomEvent<JollyChangeDetail<boolean>>
  ): void {
    this.deleteChildren = event.detail.value;
  }
}

customElements.define("jolly-model-editor-delete-dialog", DeleteDialog);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-model-editor-delete-dialog": DeleteDialog;
  }
}
