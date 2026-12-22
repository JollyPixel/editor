# Buttons

## `jolly-button`

Emits the native `click` event.

```html
<jolly-button icon="revert" variant="accent">Reset</jolly-button>
<jolly-button icon="close" label="Close" icon-only></jolly-button>
```

```ts
interface Button {
  icon: IconName | undefined;
  variant: ButtonVariant; // default "default"
  disabled: boolean;
  label: string; // accessible name, add title for a tooltip
  iconOnly: boolean; // attribute icon-only
  pressed: boolean | undefined; // property only, makes it a toggle
  type: "button" | "submit"; // default "button"
}

type ButtonVariant = "default" | "accent" | "success" | "danger";
```

- A click does not flip `pressed`: set it from the `click` handler.
- `type="submit"` submits the surrounding form.
- `--jolly-button-pressed-bg`, `--jolly-button-pressed-bg-hover`

## `jolly-tool-button`

A square icon button for toolbars, with an optional flyout.

```html
<jolly-tool-button icon="shape" label="Brush shape">
  <jolly-tool-button slot="flyout" icon="circle" label="Circle">
  </jolly-tool-button>
  <jolly-tool-button slot="flyout" icon="square" label="Square">
  </jolly-tool-button>
</jolly-tool-button>
```

```ts
interface ToolButton {
  icon: IconName | undefined;
  label: string; // accessible name and tooltip
  tone: IconTone | ""; // default: the tone of icon
  active: boolean; // marks the current tool
  disabled: boolean;
  // attribute flyout-side, default "right"
  flyoutSide: "above" | "below" | "left" | "right";
  // attribute tooltip-align, default "center"
  tooltipAlign: "start" | "center" | "end";
  open: boolean;
  count: number; // corner badge, hidden at 0

  show(): void; // opens the flyout
  hide(): void;
}
```

- The flyout opens on hover or click, and closes when a button inside it is
  clicked.
- Slots: default, `flyout`.
- Parts: `button`, `count`, `notch`, `tooltip`, `flyout`.
- `--jolly-tool-button-size`: default `36px`.
- `--jolly-tool-button-gap`: default `6px`.
- `--jolly-tool-button-radius`: default `--jolly-radius-md`.
