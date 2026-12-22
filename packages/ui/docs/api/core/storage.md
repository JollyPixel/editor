# Storage

Elements with a `storage-key` save their state through a `StorageAdapter`. Set
their `storage` property to replace `localStorage`.

```ts
interface StorageAdapter {
  get(key: string): string | null;
  set(key: string, value: string): void;
}
```

## `LocalStorageAdapter`

```ts
import { LocalStorageAdapter } from "@jolly-pixel/ui";

const local = new LocalStorageAdapter();
const session = new LocalStorageAdapter({
  resolve: () => sessionStorage
});
```

After a failed access, such as a full quota, it keeps values in memory.
`persistent` is then `false`.

## `MemoryStorageAdapter`

Keeps values in memory, for tests.
