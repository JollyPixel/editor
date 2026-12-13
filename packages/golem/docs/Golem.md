# Golem

One connection to a studio, with the agent token's identity. Every connection made with the same token shows the same name and color.

```ts
using golem = await Golem.connect({
  url: "http://localhost:5173",
  token: process.env.JOLLY_GOLEM_TOKEN
});
const scene = await golem.open(assetId, "scene");
```

## Options

```ts
interface GolemConnectOptions {
  url?: string | URL; // default: process.env.JOLLY_STUDIO_URL
  token?: string; // default: process.env.JOLLY_GOLEM_TOKEN
  timeoutMs?: number; // default: 10_000
  projectRoot?: string; // default: process.env.JOLLY_PROJECT ?? process.cwd()
}
```

`url` is the address the studio is served on. The socket path is derived from it, with `wss:` for an `https:` studio.

`projectRoot` is the folder the project's kind packages resolve from, as on the studio. The golem then looks in its own dependencies and in the checkout's `packages/assets/`.

## Properties

```ts
class Golem {
  readonly url: string;
  readonly role: string;
  readonly catalog: CatalogClient;
  readonly kinds: GolemKinds;
  readonly chat: ChatChannel;
  readonly profiler: GolemProfiler;
}
```

`url` is the studio address, normalized (`"http://localhost:5173/"`). `role` is the token owner's current role in the project.

`catalog` is the `CatalogClient` from `@jolly-pixel/asset-server/client`, already holding the first snapshot. Use it to list, create, rename and read assets, and for:

- `catalog.tag(assetId, name, message?)`: tags the asset's current state. Tag an asset before a scripted or bulk edit.
- `catalog.restore(assetId, name)`: brings the asset back to a tag. This is the only rollback: no one can undo a golem's edits with Ctrl+Z.
- `catalog.preview(assetId)`: the catalog preview image, or `null` when the kind renders none.

`kinds` lists the kinds this golem can open: those the project's kind packages contribute (see `Golem.connect`). `kinds.names()` lists them and `kinds.contribution(kind)` gives a kind's command schema, intents and guide, throwing `UnsupportedKindError` for another kind.

`chat` is the [`ChatChannel`](./ChatChannel.md): what people write in the studio's golem chat, and the golem's answers.

`profiler` records captures in the studio, see [Profiler](#profiler). `snapshot` renders an asset there, see [Snapshots](#snapshots).

## Methods

### `Golem.connect(options?): Promise<Golem>`

Opens the socket, joins the golem chat, waits for the catalog and reads the studio's `project-manifest.json`, which lists the scene components its editors declare and the project's kind packages. For each kind package, resolved from `projectRoot` (a local one such as `./kinds/foo` included), it imports the export subpath its `package.json` names in `jollypixel.golem` and keeps every kind its `GOLEM_KINDS` export contributes. A kind package the studio names by anything but a package name or a `./` or `../` path, such as an absolute path, is refused: its kinds stay unsupported. The packages load in parallel. The golem itself knows no kind: the first-party ones come from `@jolly-pixel/asset.scene/golem`, `@jolly-pixel/asset.script/golem` and the other asset packages. The socket's own logs go to stderr, so stdout stays free for the script or the MCP protocol.

- Throws `TypeError` when neither the option nor the environment variable gives a URL or a token.
- Rejects with `GolemTokenRefusedError` when the studio does not know the token or it was revoked.
- Rejects with `StudioUnreachableError` when the catalog does not answer within `timeoutMs`, or when `ProjectManifest.fetch` from `@jolly-pixel/server` fails: no response, an error status, or a manifest this SDK cannot parse. `error.url` holds the normalized address and `error.cause` the `CatalogUnavailableError` or the manifest error.

### `open(assetId, kind?): Promise<GolemAsset>`

Joins the asset's room and resolves once its document is loaded. Opening an asset that is already open returns the same [`GolemAsset`](./GolemAsset.md). `kind` is one kind or a list of kinds, such as `["pixelart", "blockset"]`, and narrows the return type through the `GolemAssets` interface, which each package's `golem` entry fills: import `@jolly-pixel/asset.scene/golem` and `"scene"` gives a `SceneAsset`. Without `kind`, or for a kind no imported entry declares, it returns a `GolemAsset`.

- Throws `UnknownAssetError` when the catalog has no such asset.
- Throws `KindMismatchError`, before joining the room, when the asset is not of the given `kind`. `error.kind` holds the asset's kind.
- Throws `UnsupportedKindError` for a kind `kinds` does not list. When the kind's package failed to load (not found from `projectRoot`, or no valid `GOLEM_KINDS`), `error.cause` holds why.

### `close(assetId): void`

Closes an asset the caller opened. An asset another open asset still needs stays open until that one closes: a voxel map holds the blocksets it links. `asset.close()` closes it at once.

Throws `AssetClosedError` when the caller did not open the asset, including one only a voxel map opened.

### `activity(asset, { label, progress? }): void`

Publishes what the golem is doing on that asset's room, for people in its editor, and mirrors it with the asset id on the golem chat, whose pane lists every agent's work. `label` holds 1 to 200 characters and `progress` runs from 0 to 1, as `peerActivitySchema` from `@jolly-pixel/network` checks. Publishing on another asset clears the previous one, and closing the asset clears it.

Throws `AssetClosedError` when `asset` is not open on this golem.

### `clearActivity(): void`

Clears the published activity.

The golem also publishes, as its `openAssets` presence on the catalog room, the assets it opened with `open` and the one its activity is on. The studio's asset tree draws them.

### `peers(): IterableIterator<Peer>`

The people and agents connected to the studio, without the golem itself. Each `Peer` from `@jolly-pixel/network/client` carries its `role`, its `profile` (`username`, `via` for an agent) and its `presence`.

### `assets(): IterableIterator<GolemAsset>`

The assets this golem has open.

### `status(): StudioStatus`

A JSON-ready snapshot: `url`, `role`, `peers` as `{ name, role, via? }`, the open `assets` with their `kind`, `unanswered` count and peers, and `unreadChat`, the number of messages `chat.next()` would return. `jolly-golem status` prints it.

### `dispose(): void`

Closes every open asset, the chat and the socket. `using` calls it.

## Profiler

`golem.profiler` asks a studio of the token's owner to record a capture, and keeps the last 8 so they can be compared. It never reaches another person's studio.

```ts
const before = await golem.profiler.capture({ kind: "asset", assetId }, 120);
// ... change one thing
const after = await golem.profiler.capture({ kind: "asset", assetId }, 120);
const { frames, metrics } = golem.profiler.compare(before.id, after.id);
```

```ts
type StudioTarget =
  | { kind: "asset"; assetId: string } // the asset's editor, open and on screen
  | { kind: "play" }; // the game of a running "Play with profiler"

interface GolemCapture {
  readonly id: string; // "capture-1", "capture-2"...
  readonly target: StudioTarget;
  readonly capture: Capture; // from @jolly-pixel/profiler
}
```

### `capture(target, frames, { signal? }?): Promise<GolemCapture>`

Records `frames` (1 to 600) frames of the target. An editor first renders 10 warm-up frames. Throws `StudioRequestFailedError` with the studio's reason when no studio of the owner holds the target, when the editor is off screen or already records, or when the capture does not finish within its budget (`studioCaptureTimeoutMs(frames)`: 250 ms per frame plus 10 s).

### `get(captureId): GolemCapture`

Throws `UnknownCaptureError` for an id it does not keep.

### `compare(beforeId, afterId): CaptureComparison`

`compareCaptures` from `@jolly-pixel/profiler` over two kept captures.

## Snapshots

`golem.snapshot(assetId, options?)` asks a studio of the token's owner for one PNG of how the asset renders. Like the profiler, it never reaches another person's studio.

```ts
const { bytes, views } = await golem.snapshot(assetId, {
  views: ["iso", "front", "top"],
  size: 1024
});

interface GolemSnapshotOptions {
  views?: readonly StudioSnapshotView[]; // default: ["editor"] when the studio shows the asset's editor on screen, else ["iso"]
  size?: number; // long edge of the whole image, 128 to 1_536, default GOLEM_SNAPSHOT_SIZE (1_024)
  signal?: AbortSignal;
}

interface GolemSnapshot {
  readonly type: "image/png";
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
  readonly views: readonly StudioSnapshotView[]; // the views shown, repeats removed
}
```

`StudioSnapshotView` is one of:

- `"editor"`: the asset's open editor seen from its own camera, with the editor's lighting, grids and gizmos. Post-processing such as glow and HTML overlays such as labels are left out. The editor must be on screen.
- `"iso"`, `"front"` (+Z), `"back"` (-Z), `"left"` (-X), `"right"` (+X) and `"top"` (+Y, with +Z at the bottom): the asset alone, framed to fit and rendered by the studio's preview page. These work for kinds the asset browser previews in 3D, and need no open editor.

The request goes to the owner's studio that has the asset open, or to their most recent studio when none has it open. One view comes as a single image with that view's own aspect. Several views come as a grid: up to 3 in one row, more in a near-square grid. Each square cell is labelled and fits its view on a mid-gray background.

Throws `StudioRequestFailedError` with the studio's reason in these cases: no studio of the owner is open, the editor is off screen, the kind has no 3D preview, or the studio does not render it within 30 s.

## Revoked tokens

When the owner revokes the token or loses their account, the studio refuses the golem. Every unanswered command then fails with `GolemTokenRefusedError`, and so do every later `apply` and every `open` still waiting for its document.

When the owner disconnects the golem from the studio's Users pane, the same calls fail with `GolemDisconnectedError` instead. The token still works: a new `Golem.connect` joins again.

When the owner only changes role, the golem reconnects with the new role. Commands the new role may not send fail with `CommandDeniedError`.
