# Facade panes

The facade builds panels from JavaScript, without a template. Import it from
`@jolly-pixel/ui/facade`.

## `Pane`

```ts
import { Pane } from "@jolly-pixel/ui/facade";

const pane = new Pane({ title: "Renderer" });
pane.addBinding(settings, "opacity", { min: 0, max: 1 });
```

A pane has every [`add*()` method](./builders.md).

```ts
interface PaneOptions extends FieldLayoutOptions {
  title?: string;
  key?: string; // identity in a dock layout
  icon?: IconName;
  tone?: IconTone;
  container?: HTMLElement; // default: floats under document.body
  floating?: boolean; // float inside a dock layout container
  grow?: boolean; // fill the container, default true
  collapsible?: boolean;
  locked?: boolean; // cannot be moved in a dock layout
  storageKey?: string; // default: page path and title
  labelWidth?: string; // --jolly-label-width
  hidden?: boolean;
  floatWidth?: number;
  floatHeight?: number;
}

// Default of every binding and note in the pane.
interface FieldLayoutOptions {
  labelPosition?: "inline" | "top" | "auto";
  stackBelow?: number;
}
```

- A pane with a `container` needs a [`jolly-scope`](../theme/scope.md) around
  it. A floating one creates its own.
- `pane.element` is the `jolly-pane`, or its `jolly-floating` window.
- `pane.fieldLocks` takes a [`FieldLockSource`](../peer/marks.md#field-locks).
- To make a floating pane dockable, pass the `jolly-dock-layout` as
  `container`, with `floating: true` and a `key`.

## `FacadeHost`

Adds builders to an element you authored in HTML.

```ts
const host = FacadeHost.query("jolly-pane[key=general]");
const folder = host.addFolder({ title: "Performance" });
```

- `new FacadeHost(element)` takes the element itself.
- `query(selector, root?)` throws when nothing matches.
- `dispose()` removes what the host added and keeps the element.

## `DockFacade`

Adds panes to a `jolly-dock` authored in HTML.

```ts
const dock = DockFacade.query("#tools");
const pane = new Pane({
  title: "Inspector",
  container: dock.element
});
dock.sync();
```

```ts
interface DockFacade {
  readonly element: Dock;
  hidden: boolean;
  sync(): void; // call it after adding panes
}
```

`DockFacade.from(element)` and `DockFacade.query(selector, root?)` throw when
the dock is missing or outside a loaded `jolly-dock-layout`.

## `createExamplePane()`

Sets up the tools dock of an example page, with a page switcher and theme
controls, and returns the pane to fill. F3 toggles the dock.

```ts
const pane = createExamplePane({
  title: "Block Shapes",
  examples: {
    Home: "/",
    "Block Shapes": "/shapes/"
  },
  storageKey: "voxel-renderer-examples"
});
```

It uses the `jolly-dock` with id `tools`, or creates one. The page needs a
`jolly-dock-layout` or a `jolly-scope`.
