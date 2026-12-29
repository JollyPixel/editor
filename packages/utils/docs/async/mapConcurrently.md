# mapConcurrently

```ts
function mapConcurrently<TItem, TResult>(
  items: Iterable<TItem>,
  concurrency: number,
  work: (item: TItem) => Promise<TResult>
): Promise<TResult[]>;
```

Runs `work` on every item, at most `concurrency` at a time, and resolves with
the results in the order of the items. When one call rejects, it rejects with
that error and starts no other item. Calls already running are not cancelled.

```ts
import { mapConcurrently } from "@jolly-pixel/utils";

const files = await mapConcurrently(
  paths,
  16,
  (path) => source.read(path)
);
```
