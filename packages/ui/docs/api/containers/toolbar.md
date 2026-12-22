# Toolbars and rails

## `jolly-toolbar`

A row or column of controls with the toolbar role.

```html
<jolly-toolbar label="Editing tools">
  <jolly-button>Move</jolly-button>
  <jolly-button>Paint</jolly-button>
</jolly-toolbar>
```

```ts
interface Toolbar {
  orientation: "horizontal" | "vertical"; // default "horizontal"
  label: string; // accessible name
}
```

## `jolly-rail`

A compact strip of controls, without a role.

```html
<jolly-rail
  orientation="horizontal"
  floating
  role="toolbar"
  aria-label="Tools"
>
  <jolly-rail-group role="group" aria-label="History">
    <jolly-tool-button icon="undo" label="Undo"></jolly-tool-button>
    <jolly-tool-button icon="redo" label="Redo"></jolly-tool-button>
  </jolly-rail-group>
  <jolly-rail-group divided role="group" aria-label="Clipboard">
    <jolly-tool-button icon="duplicate" label="Duplicate">
    </jolly-tool-button>
  </jolly-rail-group>
</jolly-rail>
```

```ts
interface Rail {
  orientation: "horizontal" | "vertical"; // default "vertical"
  floating: boolean; // raised, for a strip over a viewport
}
```

- `--jolly-rail-opacity`: default `1`, applies to every rail below the element
  that sets it.

## `jolly-rail-group`

A run of related controls inside a rail.

```ts
interface RailGroup {
  divided: boolean; // default false, draws a divider before the group
}
```

- `--jolly-rail-group-divider-inset`: default `6px`, a `margin-inline` value.
