# `FormDialog`

`FormDialog` is the base class of a dialog element that asks for a few fields
and resolves the answer. It renders a [`jolly-dialog`](./dialog.md) with an
optional message, the fields, Cancel and one or more actions, and settles
through a [`DialogRequest`](./dialog-request.md).

```ts
import { html, type TemplateResult } from "lit";
import type {
  FormDialogFrame,
  JollyChangeDetail
} from "@jolly-pixel/ui";
import { FormDialog } from "@jolly-pixel/ui/elements/dialog";
import "@jolly-pixel/ui/elements/text";

class RenameDialog extends FormDialog<string, string> {
  #name = "";

  protected get frame(): FormDialogFrame {
    return {
      heading: "Rename asset",
      size: "sm",
      actions: [
        {
          value: "confirm",
          label: "Rename",
          disabled: this.#name.trim() === ""
        }
      ]
    };
  }

  protected reset(name: string): void {
    this.#name = name;
    this.requestUpdate();
  }

  protected result(): string {
    return this.#name.trim();
  }

  protected override focusTarget(): HTMLElement | null {
    return this.renderRoot.querySelector("jolly-text");
  }

  protected override renderFields(): TemplateResult {
    return html`
      <jolly-text
        label="Name"
        .value=${this.#name}
        @jolly-input=${(event: CustomEvent<JollyChangeDetail<string>>) => {
          this.#name = event.detail.value;
          this.requestUpdate();
        }}
      ></jolly-text>
    `;
  }
}

customElements.define("rename-dialog", RenameDialog);

const dialog = new RenameDialog();
document.body.append(dialog);
const name = await dialog.open("hero.png");
```

`FormDialog` registers no tag: define the subclass yourself. The root entry
exports its types only, since the class renders `jolly-dialog`.

## Type parameters

```ts
abstract class FormDialog<TContext, TResult, TAction extends string = "confirm">
```

- `TContext`: what `open()` takes to fill the fields.
- `TResult`: what the dialog resolves.
- `TAction`: the values of its actions. Several actions let one dialog answer
  differently, such as Replace and Add.

## Frame

```ts
interface FormDialogFrame<TAction extends string = "confirm"> {
  heading: string;
  icon?: IconName;
  intent?: DialogIntent;
  size?: DialogSize;
  message?: string;
  actions: readonly FormDialogAction<TAction>[];
  cancelLabel?: string; // default "Cancel"
  focus?: TAction | "cancel";
}

interface FormDialogAction<TAction extends string = "confirm"> {
  value: TAction;
  label: string;
  variant?: ButtonVariant; // default "accent"
  disabled?: boolean;
}
```

- `frame` is read on every render. Derive it from state so `disabled` and the
  labels follow the fields.
- `message` draws a paragraph above the fields.
- Cancel comes first, then the actions in order. Each button carries
  `data-action` with its value, or `cancel`.
- A `disabled` action never confirms, even when its button is clicked from
  code.
- `focus` names the button focused on open. A danger dialog sets it to
  `"cancel"`, so Enter pressed on open cancels.

## Members

### `open(context: TContext): Promise<TResult | null>`

Calls `reset(context)`, shows the dialog and focuses `focusTarget()`. Resolves
`result(action)` when an enabled action is clicked and `canConfirm(action)`
accepts it, or `null` when the dialog closes any other way.

### Methods to implement

- `frame`: a getter returning the [frame](#frame).
- `reset(context)`: puts the fields back for a new question.
- `result(action)`: the answer for the clicked action.

### Methods to override

- `renderFields()`: the content under the message. Default: nothing.
- `canConfirm(action)`: refuses an action, for example after revalidating a
  draft. Default: `true`.
- `focusTarget()`: the element focused on open, such as a field. Default: the
  button named by `focus`, or else the last enabled action.
