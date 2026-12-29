# Object store persistence

`ObjectAssetSource` keeps assets in an S3-like service. It depends on no client
library: you give it an `ObjectStore`, six methods over the client you use.

```ts
import {
  ObjectAssetSource,
  type ObjectStore
} from "@jolly-pixel/asset-source";

const source = new ObjectAssetSource(store, {
  prefix: "games/castle"
});

await source.write("textures/grass.png", bytes);
```

Every key starts with `prefix`, here `games/castle/textures/grass.png`. The `/`
after the prefix is added when missing. By default there is no prefix.

## `ObjectStore`

```ts
interface ObjectStore {
  get(key: string): Promise<Uint8Array | null>;
  has(key: string): Promise<boolean>;
  put(key: string, data: Uint8Array): Promise<void>;
  putIfAbsent(key: string, data: Uint8Array): Promise<boolean>;
  delete(key: string): Promise<void>;
  list(prefix: string): AsyncIterable<string>;
}
```

- `get` returns `null`, and `has` returns `false`, only when the service says the
  object does not exist. Any other answer must reject. S3 answers 403 instead of
  404 for a missing key when the `s3:ListBucket` permission is missing.
- `get` returns bytes the caller may change, and `put` keeps no reference to the
  bytes it was given.
- `putIfAbsent` writes atomically and returns `false` when the key is taken. On
  S3, send `If-None-Match: *`: 412 means taken, 409 means try again.
- `delete` resolves when the key does not exist.
- `list` yields every key starting with `prefix`, in any order. It reads all the
  pages or throws: assets missing from a listing look deleted to the asset
  server.

## Behavior

- Failures of the store reject the operation unchanged. The source does not
  retry.
- Folders are empty objects whose key ends with `/`, such as
  `games/castle/maps/`. Keep them when you copy a bucket.
- `list`, `folders` and `deleteFolder` read the listing of the store each time.

The source implements the shared [`AssetSource`](../../README.md#assetsource) storage
contract. `isIgnored` matches the `.jollypixel/` state directory only, and
the source does not provide `watch`.
