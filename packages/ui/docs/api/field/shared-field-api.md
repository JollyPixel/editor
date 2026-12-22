# Shared field API

Properties and events common to every field.

## Properties

```ts
interface JollyField<T> {
  label: string; // empty: no label column
  description: string;
  value: T | typeof Mixed; // property only
  default: T | undefined; // property only, enables the revert button
  error: string | null;
  disabled: boolean;
  readonly: boolean;
  colored: boolean; // active parts use the accent fill
  align: "start" | "end"; // default "start"
  // attribute label-position, default "inline"
  labelPosition: "inline" | "top" | "auto";
  stackBelow: number; // attribute stack-below, px, default 200
  // attribute description-display
  descriptionDisplay: "block" | "tooltip" | "caption";

  // Collaboration
  path: string | null; // default null
  editors: readonly PresencePeer[]; // property only
  readonly lockedBy: PresencePeer | null;
}
```

- `labelPosition="auto"` puts the label above the value while the field is
  narrower than `stackBelow`.
- `descriptionDisplay`: `"block"` is a line under the row, `"caption"` a line
  under the label, `"tooltip"` an information button.

## Events

```ts
interface FieldEvents<T> {
  "jolly-input": { value: T; }; // edit in progress
  "jolly-change": { value: T; }; // committed edit
}
```

- The detail type is `JollyChangeDetail<T>`.
- Both bubble, cross shadow roots and cannot be cancelled.
- Write the value back on `jolly-change`: the next render shows the old one
  otherwise.

## Mixed values

`Mixed` stands for a multi-selection whose values differ. The field shows a
placeholder until an edit commits a concrete value. `isMixed(value)` narrows
it, and `FieldValue<T>` is `T | typeof Mixed`.

## Collaboration

- `path` identifies the field between clients. Build it from model ids.
- Under a pane with a [`FieldLockSource`](../peer/marks.md#field-locks), a field
  with a `path` claims it while focused, and `editors` is filled for you.
- `lockedBy` is the remote peer editing the field. A locked field is
  read-only.

## Styling

- `--jolly-label-width`: width of the label column.
- `--jolly-label-max-width`: default `45%`.
- `--jolly-field-label-color`: default `--jolly-text-muted`.

### Insets

- `--jolly-field-inset-start`: space before the label, default
  `--jolly-space-1`. Set it to `0px` inside a padded container.
- `--jolly-field-inset-end`: space after the value, default `0px`.
- `--jolly-field-label-gap`: space between the start inset and the label text.
- `--jolly-field-lead`: top margin of a field that is the first child of its
  container.

### CSS mixins

For your own Lit styles, from the root entry point:

- `foldedFieldCaptions`: folds the captions of every field below an element
  into information buttons.
- `fieldTextIndent`: aligns other text with the field labels.

```ts
import { foldedFieldCaptions } from "@jolly-pixel/ui";

const styles = css`
  .body.folded {
    ${foldedFieldCaptions}
  }
`;
```
