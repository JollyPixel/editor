# `jolly-search`

A search box. It is not a field: it owns its `value`. A
[searchable pane](../containers/pane.md#searching-content) already has one.

```html
<jolly-search placeholder="Search assets"></jolly-search>
```

```ts
interface Search {
  value: string; // setting it emits nothing
  placeholder: string; // default "Search"
  label: string; // accessible name, default "Search"
  compact: boolean; // only a magnifier button until opened
  expanded: boolean; // the compact box is shown
  disabled: boolean;

  open(): Promise<void>; // expands and focuses
  clear(): void;
}

interface SearchEvents {
  "jolly-input": { value: string; }; // every keystroke
  "jolly-change": { value: string; }; // Enter, clear or Escape
}
```

## Styling

- Parts: `box`, `trigger`.
- `--jolly-search-bg`, `-bg-hover`, `-bg-focus`
- `--jolly-search-trigger-bg`, `-bg-hover`, `-width`, `-height`, `-icon-size`,
  `-opacity`
