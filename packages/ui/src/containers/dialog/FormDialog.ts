// Import Third-party Dependencies
import {
  LitElement,
  html,
  nothing,
  type TemplateResult
} from "lit";
import { query } from "lit/decorators.js";

// Import Internal Dependencies
import type {
  Dialog,
  DialogSize
} from "./Dialog.ts";
import { DialogRequest } from "./DialogRequest.ts";
import type { DialogIntent } from "./dialogHeader.ts";
import type { ButtonVariant } from "../../controls/button/Button.ts";
import type { IconName } from "../../icon/registry.ts";
import "./Dialog.ts";
import "../../controls/button/Button.ts";

export interface FormDialogAction<TAction extends string = "confirm"> {
  value: TAction;
  label: string;
  variant?: ButtonVariant;
  disabled?: boolean;
}

export interface FormDialogFrame<TAction extends string = "confirm"> {
  heading: string;
  icon?: IconName;
  intent?: DialogIntent;
  size?: DialogSize;
  message?: string;
  actions: readonly FormDialogAction<TAction>[];
  cancelLabel?: string;
  focus?: TAction | "cancel";
}

export abstract class FormDialog<
  TContext,
  TResult,
  TAction extends string = "confirm"
> extends LitElement {
  @query("jolly-dialog")
  declare _dialog: Dialog;

  #request = new DialogRequest<TResult>(this, {
    dialog: () => this._dialog,
    focus: () => this.focusTarget()
  });

  protected abstract get frame(): FormDialogFrame<TAction>;

  protected abstract reset(
    context: TContext
  ): void;

  protected abstract result(
    action: TAction
  ): TResult;

  protected renderFields(): unknown {
    return nothing;
  }

  protected canConfirm(
    _action: TAction
  ): boolean {
    return true;
  }

  protected focusTarget(): HTMLElement | null {
    const { focus } = this.frame;
    if (focus !== undefined) {
      return this.renderRoot.querySelector<HTMLElement>(
        `jolly-button[data-action="${focus}"]`
      );
    }

    const actions = this.renderRoot.querySelectorAll<HTMLElement>(
      "jolly-button[slot=actions]:not([disabled])"
    );

    return actions.item(actions.length - 1);
  }

  open(
    context: TContext
  ): Promise<TResult | null> {
    this.reset(context);

    return this.#request.open();
  }

  override render(): TemplateResult {
    const {
      heading,
      icon = "",
      intent = "",
      size = "",
      message = "",
      actions,
      cancelLabel = "Cancel"
    } = this.frame;

    return html`
      <jolly-dialog
        heading=${heading}
        icon=${icon}
        intent=${intent}
        size=${size}
      >
        ${message === "" ? nothing : html`<p>${message}</p>`}
        ${this.renderFields()}
        <jolly-button
          slot="actions"
          data-action="cancel"
          @click=${this.#cancel}
        >${cancelLabel}</jolly-button>
        ${actions.map((action) => html`
          <jolly-button
            slot="actions"
            variant=${action.variant ?? "accent"}
            data-action=${action.value}
            ?disabled=${action.disabled === true}
            @click=${() => this.#confirm(action)}
          >${action.label}</jolly-button>
        `)}
      </jolly-dialog>
    `;
  }

  #confirm(
    action: FormDialogAction<TAction>
  ): void {
    if (action.disabled !== true && this.canConfirm(action.value)) {
      this.#request.confirm(this.result(action.value), action.value);
    }
  }

  #cancel(): void {
    this.#request.cancel();
  }
}
