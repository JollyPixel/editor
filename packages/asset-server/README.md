<p align="center">
  <img src="./docs/banner.png" alt="JollyPixel">
</p>

Event-sourced asset projection, reconciliation and catalog delivery

## 💃 Getting Started

Install the package with pnpm:

```bash
$ pnpm add @jolly-pixel/asset-server
```

## 👀 Usage example

```ts
import http from "node:http";
import { DEFAULT_WEBSOCKET_PATH } from "@jolly-pixel/network";
import { WebsocketTransport } from "@jolly-pixel/network/node";
import { textureAssetKind } from "@jolly-pixel/asset-server";
import { AssetServer } from "@jolly-pixel/asset-server/node";

await using assetServer = await AssetServer.open({
  root: "./assets",
  handlers: [textureAssetKind()]
});

const httpServer = http.createServer().listen(3000);
new WebsocketTransport({
  path: DEFAULT_WEBSOCKET_PATH,
  httpServer,
  server: assetServer.network
});
```

On startup, the backend catalogs files already present in `./assets`. Changes
made through `assetServer.backend.writer` are appended to the event store and
written to the asset source. Changes made by external tools are detected and
appended as system events.

`AssetServer` is the backend plus a network `Server`, with a filesystem source
and a sqlite event log under `root`. A host with its own source and event log,
such as a browser tab, builds the backend and attaches it to a `Server`:

```ts
import * as EventStore from "@jolly-pixel/event-store";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";
import { Server } from "@jolly-pixel/network";
import {
  createAssetBackend,
  textureAssetKind
} from "@jolly-pixel/asset-server";

await using backend = await createAssetBackend({
  source: new MemoryAssetSource(),
  eventStore: EventStore.persistence.memory(),
  handlers: [textureAssetKind()]
});

const server = new Server();
backend.attach(server);
```

## 🧪 Testing helpers

`@jolly-pixel/asset-server/testing` runs an asset kind's live room in memory,
for the tests of packages that ship asset kinds.

```ts
import { LiveAssetSession } from "@jolly-pixel/asset-server/testing";

const session = new LiveAssetSession(myAssetKind(), myDocumentKind(), {
  converged: (document, state) => assert.deepEqual(document.toJSON(), state.toJSON())
});
const { document } = await session.join("B");

document.rename("Mine");
await session.send("A", { action: "renamed", name: "Theirs" });
await session.settle();
```

- `LiveAssetSession` connects synced documents to a kind's live room. `join()`
  resolves once the client's document is ready. `send()` plays another client.
  `settle()` exchanges messages and answers resync requests until nothing moves,
  then calls `converged` for every peer. To test what happens in between, call
  `upload(peer)` and `deliver(peer)` yourself.
- `FoldedAsset` applies stored events to an asset state: `load()`,
  `command()`, `delete()` and `fold()`. `reloaded()` returns a copy loaded
  from its serialized content, without the kind's parts.
- `openAssetProject({ handlers, files })` opens a backend over in-memory files
  and events, without watching them. `join(clientId, assetId)` connects a client
  to an asset's room and `events(assetId, eventType)` lists what was stored.
  Dispose of it with `await using`.
- `LiveAssetRoom` serves the kind's live room for asset `"asset-1"`. Drive it
  with `connect()`, `send()`, `receive()` and `resync()`, awaiting each, then
  read what it sent a client with `take()`. `send()` adds the network header to
  a command, and `receive()` takes the message as it is. Its snapshots carry the
  room version, as a real room's do. Pass `{ path, files }` to set the path the
  room reports and the project files it can read, such as
  `{ ".editorconfig": "root = true" }`.
- `mockAssetRoom()` returns network's `FakeRoom`. It records what the client
  sends in `sent`, and `receive()` feeds it server messages.
- `roomBinding({ kind, state })` builds the `AssetRoomBinding` a test passes to
  `commands.live()` directly. It takes the same `path` and `files` as
  `LiveAssetRoom`, plus `assetId` (default `"asset-1"`), `version` and
  `contentRef`.

## 📈 Benchmarks

```bash
$ pnpm --filter @jolly-pixel/asset-server bench
$ pnpm --filter @jolly-pixel/asset-server bench catalog --allocations
$ pnpm --filter @jolly-pixel/asset-server bench:load --scenario edit --clients 50
```

`bench` runs the micro suites in `bench/`. `bench:load` drives a backend over
real WebSockets and HTTP. Run `bench:load --help` to see the scenarios and options.

## ✨ Contributors guide

Read the [contributing guide][contributing] before submitting a change.

Run these commands from the monorepo root:

```bash
$ pnpm --filter @jolly-pixel/asset-server test
$ pnpm run lint
```

> [!CAUTION]
> Include tests when adding a feature or fixing a bug.

## 📃 License

MIT

<!-- Reference-style links -->

[contributing]: ../../CONTRIBUTING.md
