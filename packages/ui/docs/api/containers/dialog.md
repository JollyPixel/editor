# Dialogs

- To ask one question, use a [helper](#helpers).
- To ask for a few fields, extend [`FormDialog`](#formdialog).
- For any other footer or content, render [`jolly-dialog`](#jolly-dialog) and
  settle it with [`DialogRequest`](#dialogrequest).

## Helpers

Promise-based dialogs created under `document.body`.

```ts
import {
  showChoice,
  showConfirm,
  showPrompt
} from "@jolly-pixel/ui/elements/dialog";

const name = await showPrompt({
  title: "New layer",
  label: "Layer name"
});
const remove = await showConfirm({
  title: "Delete layer?",
  message: "This cannot be undone.",
  danger: true
});
const mode = await showChoice({
  title: "Import texture",
  message: "Replace the current texture or add a new one?",
  actions: [
    { value: "replace", label: "Replace" },
    { value: "add", label: "Add", variant: "accent" }
  ],
  focus: "add"
});
```

```ts
// Trimmed, null on cancel.
function showPrompt(
  options: PromptOptions
): Promise<string | null>;

function showConfirm(
  options: ConfirmOptions
): Promise<boolean>;

// Null on cancel.
function showChoice<TValue extends string>(
  options: ChoiceOptions<TValue>
): Promise<TValue | null>;

function resolveStoredPrompt(
  options: StoredPromptOptions
): Promise<string>;

interface DialogHeaderOptions {
  title?: string;
  icon?: IconName;
  tone?: IconTone;
  intent?: DialogIntent;
}

interface PromptOptions extends DialogHeaderOptions {
  label: string;
  defaultValue?: string;
  confirmLabel?: string; // default "OK"
  cancelLabel?: string; // default "Cancel"
}

interface ConfirmOptions extends DialogHeaderOptions {
  message: string;
  confirmLabel?: string; // default "OK"
  cancelLabel?: string; // default "Cancel"
  danger?: boolean; // also defaults intent to "danger"
}

interface ChoiceOptions<TValue extends string = string>
  extends DialogHeaderOptions {
  message: string;
  content?: readonly Node[]; // appended under the message
  actions: readonly ChoiceAction<TValue>[];
  cancelLabel?: string; // default "Cancel"
  focus?: TValue; // action focused on open
}

interface ChoiceAction<TValue extends string = string> {
  value: TValue; // not "cancel"
  label: string;
  variant?: ButtonVariant;
}

interface StoredPromptOptions extends PromptOptions {
  storage?: StorageAdapter; // default LocalStorageAdapter
  storageKey: string;
  fallbackValue: string; // stored and returned for an empty answer
}
```

`resolveStoredPrompt` returns the stored value, or prompts and stores the
answer when there is none.

To read fields passed as `content`, listen to their `jolly-input` event.

## `FormDialog`

Base class of a dialog element with fields. It draws the message, the fields,
Cancel and the actions, and resolves the answer.

```ts
import { html, type TemplateResult } from "lit";
import { customElement, state } from "lit/decorators.js";
import type {
  FormDialogFrame,
  JollyChangeDetail
} from "@jolly-pixel/ui";
import { FormDialog } from "@jolly-pixel/ui/elements/dialog";
import "@jolly-pixel/ui/elements/number";

@customElement("export-dialog")
export class ExportDialog extends FormDialog<number, ExportOptions> {
  @state()
  declare scale: number;

  protected get frame(): FormDialogFrame {
    return {
      heading: "Export",
      size: "sm",
      actions: [{ value: "confirm", label: "Export" }]
    };
  }

  protected reset(scale: number): void {
    this.scale = scale;
  }

  protected result(): ExportOptions {
    return { scale: this.scale };
  }

  protected override renderFields(): TemplateResult {
    return html`
      <jolly-number
        label="Scale"
        .value=${this.scale}
        @jolly-change=${this.#onScale}
      ></jolly-number>
    `;
  }

  #onScale = (event: CustomEvent<JollyChangeDetail<number>>) => {
    this.scale = event.detail.value;
  };
}

const options = await exportDialog.open(1); // null when cancelled
```

```ts
abstract class FormDialog<
  TContext,
  TResult,
  TAction extends string = "confirm"
> {
  open(context: TContext): Promise<TResult | null>;

  // Read on every render.
  protected abstract get frame(): FormDialogFrame<TAction>;
  protected abstract reset(context: TContext): void; // called by open()
  protected abstract result(action: TAction): TResult;

  protected renderFields(): unknown; // a Lit template, default: nothing
  protected canConfirm(action: TAction): boolean; // default: true
  // Default: the frame.focus button, else the last enabled action.
  protected focusTarget(): HTMLElement | null;
}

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

## `jolly-dialog`

```html
<jolly-dialog heading="Delete layer?" intent="danger">
  <p>This cannot be undone.</p>
  <jolly-button slot="actions">Cancel</jolly-button>
  <jolly-button slot="actions" variant="danger">Delete</jolly-button>
</jolly-dialog>
```

### Properties

```ts
interface Dialog {
  heading: string;
  icon: IconName; // default: the icon of intent
  // Default: the tone of the surrounding pane, else of the icon.
  tone: IconTone | "";
  intent: DialogIntent | ""; // colours the header, wins over tone
  // Close button, Escape and backdrop, default true.
  dismissible: boolean;
  // 360, 480 or 640px wide. Default "": fits the content.
  size: DialogSize | "";
  headingEditable: boolean; // attribute heading-editable

  readonly open: boolean;
  readonly closing: boolean; // from close() until jolly-exited
}

type DialogIntent = "info" | "success" | "warning" | "danger";
type DialogSize = "sm" | "md" | "lg";
```

`DIALOG_INTENTS` lists the intents. `isDialogIntent(value)` narrows a string.

### Events

```ts
interface DialogEvents {
  "jolly-cancel": undefined; // Escape, close button or backdrop
  "jolly-close": { returnValue: string; }; // on every close
  "jolly-exited": undefined; // exit transition ended
  // Write it back to heading.
  "jolly-heading-change": { heading: string; };
}
```

- Keep the body unchanged until `jolly-exited`, while it fades out.
- Do not read an answer from `returnValue`: Escape keeps the one of the
  previous close.

### Methods

```ts
showModal(): Promise<void>;
close(returnValue?: string): void;
confirmInline(options: InlineConfirmOptions): Promise<boolean>;

interface InlineConfirmOptions {
  message: string;
  confirmLabel?: string; // default "OK"
  cancelLabel?: string; // default "Cancel"
  danger?: boolean;
}
```

`confirmInline` asks in the footer of the open dialog, instead of stacking a
second one. It resolves `false` when dismissed or when the dialog is closed.

### Default action

Enter activates the `actions` element with `data-default`, otherwise the last
one with `variant` `accent` or `danger`. A focused field commits its draft
first.

### Slots and styling

- Slots: default, `leading` (start of the footer), `actions` (end of the
  footer).
- Parts: `header`, `icon`, `title`, `close`, `confirmation`.
- `--jolly-dialog-header-bg`
- `--jolly-dialog-chrome-bg`: footer fill.
- `--jolly-dialog-inset`: padding, default `--jolly-space-3`.
- `--jolly-dialog-chrome-padding`: block padding of the header and footer.
- `--jolly-dialog-backdrop`
- `--jolly-dialog-backdrop-filter`: default `blur(2px)`. Set it to `none` for
  a dialog that previews edits on the page behind it.
- `--jolly-header-texture-color`, `--jolly-header-texture-opacity`

## `DialogRequest`

Turns a `jolly-dialog` rendered by your element into a promise.

```ts
import { DialogRequest, type Dialog } from "@jolly-pixel/ui";

class AddLayerDialog extends LitElement {
  @query("jolly-dialog")
  declare _dialog: Dialog;

  #request = new DialogRequest<AddLayerResult>(this, {
    dialog: () => this._dialog,
    focus: () => this._nameField
  });

  open(): Promise<AddLayerResult | null> {
    return this.#request.open();
  }

  #confirm(): void {
    this.#request.confirm({ name: this._name });
  }
}
```

```ts
new DialogRequest<TResult>(
  host: DialogRequestHost, // the element
  options: DialogRequestOptions
)

interface DialogRequestOptions {
  dialog: () => RequestedDialog; // usually a jolly-dialog
  focus?: () => HTMLElement | null;
}

interface DialogRequest<TResult> {
  readonly pending: boolean;
  // Null when closed any other way than confirm().
  open(): Promise<TResult | null>;
  confirm(result: TResult, returnValue?: string): void;
  cancel(): void;
}
```

Calling `open()` again resolves the pending request with `null`.
