# Builders

`Pane`, `FacadeFolder` and `FacadeHost` are containers: they share the methods
below.

```ts
interface FacadeContainer extends FacadeItem {
  addBinding(object, key, options?): FacadeBinding;
  addBindings(object, fields, onChange?): BindingGroup;
  addMonitor(object, key, options?): FacadeMonitor;
  addMonitors(object, fields): void;
  addFolder(options?): FacadeFolder;
  addButton(options?): FacadeButton;
  addSeparator(): FacadeSeparator;
  addNote(options?): FacadeNote;
  addPresence(options?): Presence;
  addThemePreferences(options?): FacadeThemePreferences;
  addElement(element): FacadeElement;
  refresh(): void; // re-reads every binding and monitor
  disposeAll(): void; // disposes the builders added
}

// Shared by every builder.
interface FacadeItem {
  readonly element: HTMLElement;
  hidden: boolean;
  disabled: boolean;
  dispose(): void;
}
```

See [Bindings](./binding.md) for `addBinding` and `addBindings`.

## Folders

```ts
const folder = pane.addFolder({ title: "Layer", expanded: false });
folder.addBinding(state, "visible");
```

`expanded` defaults to `true`.

## Monitors

A read-only row for a number, a string or a vector. Monitors have no timer:
call `refresh()` when the value changed.

```ts
pane.addMonitor(stats, "frameMs", {
  label: "Frame",
  view: "graph",
  format: (value) => `${value.toFixed(1)} ms`
});

pane.addMonitors(stats, {
  status: { label: "State" },
  calls: { label: "Draw calls" }
});
```

```ts
interface MonitorOptions<TValue> {
  label?: string;
  format?: (value: TValue) => string;
  view?: "graph"; // each refresh adds a sample
  min?: number; // graph only
  max?: number; // graph only
  rows?: number; // graph only
  precision?: number; // decimals per vector axis, default 2
}
```

## Buttons and separators

```ts
pane.addButton({ title: "Reset" }).on("click", () => reset());
pane.addSeparator();
```

## Notes

A line of text aligned with the fields. `label` and `description` stay
writable.

```ts
const note = folder.addNote({
  description: "Hidden peers are skipped."
});
note.description = "Updated copy.";
```

```ts
interface NoteOptions extends FieldLayoutOptions {
  label?: string;
  description?: string;
  descriptionDisplay?: "block" | "tooltip" | "caption";
  align?: "start" | "end";
}
```

## Presence

A [`jolly-presence`](../peer/presence.md) list.

```ts
const presence = pane.addPresence({ max: 5, selectable: true });
presence.update(peers);
const stop = presence.onSelect((clientId) => focusOn(clientId));
```

## Theme preferences

[Theme and density controls](../theme/scope.md#jolly-theme-preferences).

```ts
pane.addThemePreferences({ storageKey: "examples" });
```

```ts
interface ThemePreferencesOptions {
  layout?: "inline" | "stack"; // default "stack"
  storageKey?: string;
  target?: HTMLElement; // default: the nearest jolly-scope
}
```

## Your own elements

```ts
const canvas = document.createElement("canvas");
const preview = folder.addElement(canvas);
preview.hidden = true;
```

Use it instead of `element.append()`, so `disposeAll()` removes the element.
