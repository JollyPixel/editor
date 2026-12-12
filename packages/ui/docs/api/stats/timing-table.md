# `jolly-timing-table`

`jolly-timing-table` lists named CPU and GPU times, such as render passes, with
a bar showing each row's share of the costliest one.

```ts
import "@jolly-pixel/ui/elements/timing-table";

const table = document.createElement("jolly-timing-table");
table.rows = [
  { name: "Scene", cpu: 2.1, gpu: 3.4 },
  { name: "Output", cpu: 0.2, gpu: null }
];
table.note = "GPU times need timestamp queries.";
document.body.append(table);
```

## Properties

```ts
interface TimingTableElement {
  rows: readonly TimingRow[]; // property only, shown in the given order
  note: string; // "note", shown under the table when not empty
  empty: string; // "empty", shown without rows, default "Nothing measured yet"
}

interface TimingRow {
  readonly name: string;
  readonly cpu: number; // ms
  readonly gpu: number | null; // ms, a dash when null
}
```

- Times use `formatMilliseconds` from `@jolly-pixel/utils`.
- The bar behind a name is the higher of its CPU and GPU times, relative to
  the highest of all rows.

## Parts

- `table`, `note`, `empty`.
