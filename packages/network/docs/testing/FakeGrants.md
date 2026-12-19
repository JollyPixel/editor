# FakeGrants

Stands in for a [`RoomGrants`](../client/Client.md#roomgrants-api) in unit
tests of code that reads capabilities, imported from
`@jolly-pixel/network/testing`. No room is involved.

```ts
import { FakeGrants } from "@jolly-pixel/network/testing";

const grants = new FakeGrants(PIXEL_CAPABILITY_TABLE);

grants.grant("palette");
grants.current.has("pixels"); // false
```

## `new FakeGrants(table, current?)`

`current` defaults to `table.full`.

- `grant(...capabilities)` replaces `current` with exactly these capabilities
  and emits `change`.
- `viewOnly()` grants none.
- `deny(event)` emits `denied`.
- `dispose()` does nothing.
