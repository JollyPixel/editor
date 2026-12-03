# Dialogs

Ask the user something and wait for the answer. A helper covers a single
question. A dialog element of your own covers a form.

## 1. Ask one question

```ts
import {
  showChoice,
  showConfirm,
  showPrompt
} from "@jolly-pixel/ui/elements/dialog";

const remove = await showConfirm({
  title: "Remove orphan voxels",
  message: "12 voxels are not attached to any layer.",
  confirmLabel: "Remove",
  danger: true
});

const name = await showPrompt({
  title: "New layer",
  label: "Name",
  defaultValue: "Layer 2"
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

- `showConfirm` resolves `false` on cancel, `showPrompt` and `showChoice`
  resolve `null`.
- Each one resolves after the dialog has closed and focus is back on the
  element that opened it, so the next step can open another dialog.
- Enter picks the default action. Escape, the close button and a click on the
  backdrop cancel.
- `danger` paints the header and the confirm button in the danger colour,
  with the `warning` icon unless `icon` names another registered glyph.

## 2. Add a few fields to a choice

`content` puts nodes under the message. Capture their values as the user types:

```ts
import "@jolly-pixel/ui/elements/text";

const tag = { name: "", message: "" };

const name = document.createElement("jolly-text");
name.label = "Name";
name.value = "";
name.addEventListener("jolly-input", (event) => {
  tag.name = (event as CustomEvent<JollyChangeDetail<string>>).detail.value;
});

const choice = await showChoice({
  title: "New tag",
  message: "A tag names this version so you can restore it later.",
  content: [name],
  actions: [{ value: "create", label: "Create", variant: "accent" }]
});
```

- `jolly-input` keeps `tag` current on every keystroke, so the value is there
  whichever way the action is chosen.
- Without `focus`, the dialog opens on its first field.
- For more than two or three fields, write a form dialog.

## 3. Write a form dialog

Extend [`FormDialog`](../api/containers/form-dialog.md). It draws the dialog,
the message, Cancel and the actions, and resolves the answer:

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
      icon: "export",
      size: "sm",
      actions: [{ value: "confirm", label: "Export" }]
    };
  }

  protected reset(
    scale: number
  ): void {
    this.scale = scale;
  }

  protected result(): ExportOptions {
    return { scale: this.scale };
  }

  protected override renderFields(): TemplateResult {
    return html`
      <jolly-number
        label="Scale"
        min="1"
        max="8"
        .value=${this.scale}
        @jolly-change=${(event: CustomEvent<JollyChangeDetail<number>>) => {
          this.scale = event.detail.value;
        }}
      ></jolly-number>
    `;
  }
}

const options = await exportDialog.open(1);
```

- `open(context)` resets the fields, so a reopened dialog never shows the last
  answer.
- Read `frame` from state: a disabled action follows the fields as they
  change.
- Enter activates the last `accent` or `danger` action, or the one marked
  `data-default`. A focused field commits its draft first.

A dialog with another footer, such as a leading Remove or buttons that do not
close it, renders `jolly-dialog` itself and settles it with
[`DialogRequest`](../api/containers/dialog-request.md):

- Resolve from the confirm handler, then close. Every other way out (Cancel,
  Escape, the close button, the backdrop) emits `jolly-close`, which resolves
  `null`.
- Do not read the answer from `returnValue`: a native dialog closed by Escape
  keeps the value of its previous close.
- `jolly-cancel` fires for Escape, the close button and the backdrop only.
  Listen to it to react to a dismissal specifically, not to settle.
- Keep the body unchanged until `jolly-exited`, so it does not change while it
  fades out.
- Set `dismissible` to `false` for a dialog that must be answered with a
  button. It also hides the close button.

## 4. Confirm inside an open dialog

Do not stack a second dialog over the first:

```ts
const confirmed = await this.dialog.confirmInline({
  message: "3 blocks use this blockset and will lose their texture.",
  confirmLabel: "Remove",
  danger: true
});
```

The footer shows the question and its two buttons, and the body goes inert
until it is answered.

## 5. Test code that asks

Pass the helper in, so a test answers without a DOM:

```ts
export class LayerCommands {
  #confirm: typeof showConfirm;

  constructor(
    confirm: typeof showConfirm = showConfirm
  ) {
    this.#confirm = confirm;
  }

  async removeEmpty(): Promise<void> {
    if (await this.#confirm({ title: "Remove empty layers", message: "…" })) {
      // ...
    }
  }
}

const commands = new LayerCommands(async() => true);
```

## Keyboard

An open dialog claims every key, so viewport shortcuts stop while it is open.
See [Toolbars and menus](./toolbars-and-menus.md).
