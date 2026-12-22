# Theme elements

## `jolly-scope`

Declares the theme tokens for its content. Elements outside a scope render
without them.

```html
<jolly-scope theme="dark" density="compact">
  <jolly-pane heading="Inspector"></jolly-pane>
</jolly-scope>
```

- `theme`: `light` or `dark`. Absent, it follows the system.
- `density`: `compact`, `default` or `comfortable`.

Both are attributes, without a JavaScript property.

## `jolly-theme-preferences`

Theme and density controls, applied to a scope and stored.

```html
<jolly-theme-preferences
  layout="stack"
  storage-key="editor:appearance"
></jolly-theme-preferences>
```

```ts
interface ThemePreferences {
  layout: "inline" | "stack"; // default "inline", "stack" in a pane
  // Property only, default: the nearest jolly-scope.
  target: HTMLElement | null;
  storageKey: string; // attribute storage-key, "" stores nothing
  storage: StorageAdapter; // property only
  defaultTheme: ThemeMode; // property only, default "auto"
  defaultDensity: Density; // property only, default "default"
}
```

## `jolly-theme-control`, `jolly-density-control`

The two controls on their own. They change no scope.

```ts
interface ThemeControl {
  value: "light" | "dark" | "auto"; // property only, default "auto"
  label: string; // default "Theme"
}

interface DensityControl {
  // property only, default "default"
  value: "compact" | "default" | "comfortable";
  label: string; // default "Density"
}
```

Both emit `jolly-change` with the new `value`.
