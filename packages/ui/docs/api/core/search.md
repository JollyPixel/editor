# Search

## `SearchQuery`

A text query that ignores case and accents.

```ts
import { SearchQuery } from "@jolly-pixel/ui";

const query = new SearchQuery("noel");
query.matches("Noël lights"); // true
query.rangeIn("Noël lights"); // { start: 0, end: 4 }
```

```ts
class SearchQuery {
  static readonly EMPTY: SearchQuery;

  constructor(text: string); // trimmed

  readonly text: string;
  readonly isEmpty: boolean;
  matches(text: string): boolean; // always true when empty
  rangeIn(text: string): SearchMatch | null;
  equals(other: SearchQuery): boolean;
}
```

## `Searchable`

Implement it on an element placed in a
[searchable pane](../containers/pane.md#searching-content), to filter its
content:

```ts
class HierarchyPanel extends LitElement implements Searchable {
  // Returns the number of matches.
  applySearch(query: SearchQuery): number {
    return this.tree.applySearch(query);
  }
}
```

It receives `SearchQuery.EMPTY` when the search clears. `jolly-tree`,
`jolly-folder`, `jolly-property-row` and every field implement it.
