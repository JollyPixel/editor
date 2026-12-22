# `jolly-layer-grid`

Numbered cells that edit a bitmask or one index, up to 32. It implements the
[shared field API](../field/shared-field-api.md).

```ts
const field = document.createElement("jolly-layer-grid");
field.label = "Cull mask";
field.names = {
  0: "Default",
  1: "Player"
};
field.value = 0b101;
```

```ts
interface LayerGrid {
  mode: "mask" | "index"; // default "mask"
  value: number; // the mask, or the selected index from 0
  count: number; // 1 to 32, default 20
  columns: number; // cells per row of one block, default 5
  start: number; // number shown on the first cell, default 1
  names: Readonly<Record<number, string>>; // tooltips, by cell index
}
```

- Bits past `count` are kept.
- `start` changes the labels only.
