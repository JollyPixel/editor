# Collaboration

How terrain edits travel between users. It builds on the command flow shared
by every asset kind: the author applies an edit at once, the room arbitrates
it, logs it and broadcasts it, and a refused edit is answered with a
correction.

## Commands

| Command | Content |
|---|---|
| `heights-patched` | Tile patches of height samples |
| `splat-patched` | Tile patches of splat indices and weights |
| `holes-patched` | Tile patches of the hole mask |
| `chunk-added` | A chunk coordinate, its seeded heights and, when undoing a removal, its splat and holes |
| `chunk-removed` | A chunk coordinate |
| `tier-changed` | A chunk coordinate, its new tier, and its heights and holes at that tier |
| `material-added` | A material, with its ID and slot |
| `material-updated` | A material ID and only the fields that changed |
| `material-removed` | A material ID |
| `texture-size-changed` | The terrain's material texture size |
| `cliff-changed` | The terrain's cliff material ID, or `null`, and its angle in degrees |
| `poi-added` | A point of interest, with its ID |
| `poi-updated` | A point-of-interest ID and only the fields that changed |
| `poi-removed` | A point-of-interest ID |

A height patch is cut into 16×16 tiles, a hole patch into 16×16 quad tiles
and a splat patch into 32×32 texel tiles, so a chunk at ×1 has 4×4 of each.
A refined chunk has 8×8 or 16×16 height and hole tiles. Each tile
carries its chunk, its index in the chunk (`z × tiles per side + x`), its
tier when it is ×2 or ×4, and its new values. A
commit holds at most 1024 tiles. The author's document captures the values
the stroke replaced when it commits, and builds the inverse for undo from
them.

Height values travel as the raw bytes of a `Float32Array` in a binary frame,
so they arrive exactly as written. The terrain kind hints compression for its
commands, so a socket that negotiated permessage-deflate deflates each patch
frame.

### Collision keys

Each tile has the key `chunk:<x>,<z>:<channel>:<tile>`, where the channel is
`h`, `s` or `x` (holes), followed by the tier on a refined chunk: `h2` or
`x4`. `chunk-added` and `chunk-removed` hold the key `chunk:<x>,<z>`,
`chunk:<x>,<z>:tier` and every tile key of their chunk at every tier, so
undoing a chunk's creation is refused once someone has sculpted it. Two
commands collide when
they share a key. A collision resolves last write wins: the later command is
admitted and overwrites the tile.

Heights, splat and holes use separate channels, so a peer painting a tile
never refuses another sculpting it, and the reverse.

`tier-changed` holds `chunk:<x>,<z>:tier` and every height and hole tile key
of its chunk at every tier. An undo checks those tiles: only the ones at the
chunk's current tier hold values, so a peer's sculpt after the change refuses
it. A point-of-interest command is keyed like a
material command, under `poi:<id>`.

`material-updated` holds `material:<id>:<field>` for each field it changes,
so two peers renaming a material and changing its tiling both land.
`material-added` and `material-removed` hold `material:<id>` and every field
key. An update that reaches the room after the material's removal is refused,
so a delete wins over a
concurrent update. `texture-size-changed` holds `terrain:texture-size`, and
`cliff-changed` holds `terrain:cliff:material` and `terrain:cliff:angle`.

## Strokes

A stroke reaches peers in two tiers.

- **Live.** While the stroke runs, the author sends ephemeral tile patches
  every 100 ms, at most 1024 tiles per message. They are neither arbitrated
  nor logged. They only show the stroke as it happens, and the commit
  overwrites them.
- **Commit.** Arbitrated commands hold the tiles the stroke changed, at most
  1024 tiles per command, so a wide commit is split into several. A commit is
  sent when the stroke ends, and earlier during a long stroke: every 2 s, or
  once 4 chunks have been touched and at least 250 ms have passed since the
  last commit. That bounds how much a conflict can roll back. The 250 ms floor
  keeps a large brush, which touches 4 chunks in one frame, from committing
  every frame; it allows at most 4 such commits per second.

The event log records the commands of each commit, not the live patches.

## Proximity

Each client publishes its interest region: the chunk under its camera and two
radii.

- Presence radius: 4 chunks (`DEFAULT_PRESENCE_RADIUS`), at most 16. The
  region is the square of chunks within that many chunks of the centre on
  each axis.
- Stream radius: 8 chunks (`STREAM_RADIUS`), measured from the centre
  chunk as a circle, 6 of them always loaded. It decides which chunks are
  loaded; see [Streaming](#streaming).

What a peer receives about someone else's stroke depends on where it is:

| Peer | Receives |
|---|---|
| Near: presence region overlaps the edited chunks | Brush ring, live patches, commit |
| Far: chunks loaded, outside the presence radius | The commit only, applied when the stroke ends |
| Chunks not loaded | The edited chunks' new overview samples, computed by the server. The chunk's state arrives when the peer subscribes. |

The roster and camera frustums from `@jolly-pixel/editor.host` stay
room-wide.

### Routing

The brush ring is a presence value. Presence goes to the whole room, and each
client draws a peer's ring only inside its own interest region.

Live patches are messages to the terrain kind's server extension. The
extension forwards each one with `sendTo` to the peers whose presence region
overlaps the patch's chunks. `@jolly-pixel/network` does not change for this;
routing moves into it only if another kind needs it.

The extension is the terrain live protocol's relay (`TerrainLiveRelay`).
Each client sends its interest region to the relay as `interest-changed` when
its camera enters another chunk, and again after a resync. Live patches travel
as `live-patched`.

A peer draws live patches in a preview layer over its document and never
writes them into the document, so an undo or a rewind cannot keep them. A
commit to a tile clears the previews of that tile. A rewind or a reload of the
document keeps the previews on the chunks that still exist and drops the rest.
The author's preview is dropped when the author leaves, or when no commit
arrives within 5 s of its last live patch. The author's own stroke goes
through the same layer until it commits, and its live patches are the tiles
it writes there. A client runs one local stroke at a time. Its
`stroke.terrain` shows the document with only that stroke's uncommitted tiles
over it. Writes after the stroke ends are ignored, and tearing the preview
down commits a stroke still in progress.

## Asset parts

The asset server keeps one live state per asset, sends it whole on join and
writes it as one file. A large terrain does not fit that model, so V1 adds
asset parts to `@jolly-pixel/asset-server`:

- A kind handler declares parts: binary files in a folder beside the asset
  file, `<asset>.parts/`. For a terrain, three parts per chunk: its heights,
  `<x>_<z>`, its splat, `<x>_<z>_splat`, and its holes, `<x>_<z>_holes`,
  absent while the chunk has none. The chunk's manifest entry holds
  `hasHoles: true` while that part exists, since the server lists parts from
  the manifest alone, and its `tier` when it is ×2 or ×4, so the parts load
  in any order. A client subscribes to all three and gets `null` for a
  hole part that does not exist. The chunk loads as soon as its heights
  arrive, painted with the overview's materials until its splat arrives; a
  splat or hole mask that arrives first waits for the heights. A terrain saved before splat parts existed loads as Ground and
  writes them on its next save.
- The join snapshot holds the manifest, the materials, the points of interest and
  the overview map. Chunks are not in it.
- A client sends `subscribeParts` and `unsubscribeParts` as its camera moves,
  and fetches the parts it subscribes to.
- The room broadcasts a command only to the peers subscribed to the parts it
  touches.
- The snapshot scheduler writes only the dirty parts, then one checkpoint
  that names the latest version of every part, so replay starts from a single
  position.
- The server keeps every part of an open terrain in memory; streaming applies
  to the wire and to storage.

The server contract is the `AssetParts` interface of
`@jolly-pixel/asset-server`.

The client side of `@jolly-pixel/network`, `CommandSync` and the pending
ledger, does not change. `SyncedTerrain` adds a `ChunkPartsChannel` to it. The
channel subscribes to the chunks the stream asks for, and completes a snapshot
with the heights of the subscribed chunks in it before the document loads it.
Messages received meanwhile apply after the snapshot, in order.

### Streaming

The document knows every chunk of the terrain through the overview map, and
holds heights only for the loaded ones. `TerrainDocument.stream`
decides which chunks are loaded.

- The editor calls `stream.follow(centre)` when its camera enters another
  chunk. Known chunks within 6 chunks of the centre (`STREAM_CORE_RADIUS`)
  are subscribed, nearest first, and unloaded past 7, so a camera on a chunk
  border does not make them flicker.
- A view holds one texture layer per loaded chunk. The editor asks the GPU for
  up to 1024 layers (`MAX_CHUNK_CAPACITY`) and falls back to 256, the WebGPU
  default; `stream.capacity` follows the view's `chunkCapacity`. At most 32
  chunks are requested at once and more follow as each arrives, so a large
  capacity never floods the connection. The core circle holds about 115; the
  stream fills the others by
  rank: the chunks of points of interest first, by priority, then the ring out
  to the stream radius (8 chunks, unloaded past 9) together with any farther
  chunk whose overview loses more than the detail thresholds, ranked by height
  lost per metre of distance, so a far spire outranks a flat chunk at the
  ring's edge. A loaded chunk counts 25% more, so the set does not flicker.
- `stream.detailThresholds` holds that height, in metres, and angle, in
  degrees; both default to Infinity, which streams no far chunk for its
  detail. The editor leaves them off, so far chunks show their overview.
- A chunk loads when its part arrives, outside any snapshot. Unloading drops
  its heights and keeps its overview samples.
- A chunk a peer adds is loaded with the heights in `chunk-added`. The stream
  subscribes to it when it lies within the radius, and unloads it otherwise.
- The room sends `heights-patched` whole to the members subscribed to its
  chunks. The others receive `outside(command)`: a `heights-patched` with no
  tiles and an `overviews` list holding each edited chunk's new 4×4 overview
  samples. The server computes them from its copy of the chunk with the
  command's tiles written in, since a peer without the chunk cannot derive
  them from a few tiles. A `tier-changed` reaches them the same way, as the
  new heights' overview samples. A client writes `overviews` only to chunks it
  has not loaded. `splat-patched` is cut down to the tiles holding overview
  points, every ×1 tile at 16 m spacing, since tile 0's texel is the
  overview's dominant material. The overview ignores holes, so the others
  receive nothing of `holes-patched`. `chunk-added`, `chunk-removed`, the
  material and the point-of-interest commands go to every member.
- An import sends, after a chunk's heights, a tile-less `heights-patched`
  with that chunk's new overview samples, so the importing client updates the
  chunks it has not loaded and undo restores them.
- The chunks of every point of interest stay subscribed at any distance, in
  the layers the core circle leaves free; see
  [points of interest][poi].
- Every overview entry and overview patch carries `detail`, the chunk's
  `[height, angle]` loss rounded up to 0.1, computed by whoever holds its
  heights, so a client ranks chunks it has never loaded.
- A chunk without a part reply yet, or unloaded while it has pending
  commands, stays consistent: the reply carries the heights at its version,
  and the server's overview samples follow every commit to it.

`chunk-added` is refused past 4096 chunks, and commands naming a chunk
outside `[-128, 127]` do not parse; see [World and chunks][world].

## Corrections

A collision alone never refuses a commit, since the later one wins. A commit
is refused, in whole or in part, when:

- a tile's chunk was removed in the meantime;
- a tile's chunk changed tier, so the patch no longer matches its grid; when
  nothing else answers the author, the correction is a `tier-changed` with
  the chunk's current heights and holes;
- a tile holds a height that is not finite or lies outside `[-4096, 4096]` m;
- the author lacks the right to edit the terrain.

Rights go through the room's existing rights gate on the terrain command
event, as for the other kinds, and refuse the whole commit. There are no
per-chunk rights in V1.

Since each sample belongs to one chunk, a refused tile cannot leave two
copies of an edge out of step.

The room admits the tiles that pass and answers the author alone with a
correction: the refused tiles with their current values, as a
`heights-patched` under the author's sequence number, so the author's
pending commit settles without a snapshot. A refused tile whose chunk is gone
has no value to send; the author drops it when the `chunk-removed` reaches
it. When no refused tile has a value, the correction is the admitted part of
the commit, or, when nothing was admitted, the `chunk-removed` of a missing
chunk: both change nothing on the author's side. Live patches are never
corrected; the commit that follows replaces them.

A tile is also refused when a newer commit already wrote it, which
last-write-wins resolves per tile. `chunk-added` and `chunk-removed` are
still refused whole, and answered with the room's snapshot.

## Undo

Each user has their own history, through `CommandHistory` from
`@jolly-pixel/history`. A stroke is one step. Undo sends the inverse patch as
a new command. If a peer has changed one of the stroke's tiles since, the undo
is refused, as for the other asset kinds.

A step whose chunks are unloaded is skipped the same way, since the client
cannot check their current heights. A step no undo tried meanwhile is
available again once its chunks load with the same heights.

A paint stroke is one step as well. Its undo is refused only when a peer has
painted one of its splat tiles since; sculpting there does not count.

Hole cuts and fills are patches like any other, so they undo the same way.
Since heights under a hole are kept, filling a hole restores the surface
exactly.

A tier change undoes with a `tier-changed` back to the old tier, carrying the
heights and holes it replaced. A Chunks tool drag undoes with the inverse of
each chunk it added or removed, as one step.

## Access

Room rights follow the commands. `src/access/TerrainAccess.ts` groups them
into capabilities: heights, paint, holes, chunks (with tiers), materials and
points of interest. A capability needs write access to all its commands.
Tools and panels without one rest and show as disabled, and importing a
heightmap needs both heights and chunks, since it can add chunks and change
tiers. A refused command is reported in the activity log.

<!-- Reference-style links for DRYness -->

[world]: ./design.md#world-and-chunks
[poi]: ./design.md#points-of-interest
