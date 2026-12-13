# Asset server glossary

This glossary defines the vocabulary for turning asset events into live state,
stored content, and catalog records. Asset identity comes from the
[asset glossary](../asset/GLOSSARY.md). Event storage and ordering come from
the [event-store glossary](../event-store/GLOSSARY.md).

## Terms

### Asset Backend

The service that coordinates event history, physical asset storage, the asset
catalog, and live editing rooms.

### Lifecycle Event

An event that creates, updates, renames, or deletes an asset. Lifecycle events
drive the asset catalog and the asset's path and content in physical storage.

### Domain Event

An asset-kind-specific event describing a change inside an asset, such as an
editing operation. The asset kind defines how the event changes live state.

### Asset Kind Handler

The behavior registered for one asset kind. It creates, loads, and clears live
state, applies the kind's domain events, and serializes that state as asset
content. Its conversions turn other formats, such as PNG, into that content
when an asset is created. A conversion can also return companion content, such
as the texture inside a CraftStudio model, created next to the asset and linked
through the kind's `rebind`. Its `companions` are the kinds it creates beside
a new empty asset, such as a blockset beside a voxel map. A create can name an
existing asset of a companion kind to link instead.

### Asset Kind Descriptor

What an asset package declares about a kind for the clients that list it:
its label, extension, icon, and its **capabilities**, named groups of the
kind's room events such as the voxel map's Voxels or Layers. A role can be
granted one capability rather than the whole kind, and a kind without
capabilities is granted only as a whole.

### Asset File

An asset's content decoded into its kind's typed form, such as a
`PixelArtFile` for a `.pixelart` asset. The kind handler decodes the file when
it loads content and encodes one when it serializes live state. Content that
fails the kind's schema throws `InvalidAssetFileError`.

### Asset Preview

An image of an asset, drawn by the optional `preview` hook of its kind handler,
such as the PNG of a pixel art. Clients ask for it with the `catalog:preview`
query. A kind without the hook has no preview.

### Asset Build

The content a game loads for an asset, made by the optional `build` hook of
its kind handler from the asset's content, under the same extension.
`AssetBuilds` keeps the build of each asset's latest revision in memory, up
to 64 MiB, and drops the least recently used past that. `PASS_THROUGH_BUILD`
serves the content as it is and is never kept, since reading the content
again costs no more. A kind without the hook cannot be played.

### Part

A piece of an asset's content that a kind stores, loads and sends on its own,
named by a part ID such as a terrain chunk's `12_-3`. The rest of the content
is the manifest. Parts live in a `<asset file>.parts/` folder beside it.

### Generation

The checkpoint of an asset with parts: one `asset.updated` event holding the
manifest, the bytes of the parts changed since the last generation, and the
version that holds each other part.

### Live State

The current in-memory state of an open asset. It is rebuilt from event history
when an asset room opens and released after the room is evicted.

### Replay

Reading an asset's events in order to rebuild live state or a projection.
Replay begins at the newest usable
[checkpoint](../event-store/GLOSSARY.md#checkpoint).

### Fold

Applying an asset's events in order to build live state or a projection. The
backend handles lifecycle events, while each asset kind defines how its domain
events change live state.

### Projection

A current representation derived from event history. Asset-server derives the
asset catalog and the intended paths and content in physical storage as
projections.

### Snapshot

A complete representation of an asset's live state. Asset rooms send a
snapshot to each joining client. After domain events, the backend can also
record the serialized state as an update so later replay can use that event as
a checkpoint and physical storage can be brought up to date.

### Content Ref

A snapshot that names a binary asset's bytes by hash instead of carrying them.
The client fetches the bytes over HTTP with the ticket the ref holds, and the
browser cache keeps them for the next open of the same content. After a
[replace](#replace), open rooms get a new ref, and the previous one resolves
until the next replace.

### Reconciliation

The comparison between physical asset storage and the state last projected
there. Differences made outside the backend become lifecycle events.

### Restore

Appending an update whose content is the content of a
[tagged](../event-store/GLOSSARY.md#tag) event. The asset keeps its path and
its history.

### Replace

Appending an update whose content comes from the client, such as a
re-imported image. The asset keeps its ID, path and history, and open rooms
reload the new content.

### Restore Point

The tag a restore or a replace puts on the content it is about to overwrite,
named `restore/<eventVersion>`. Restoring it undoes the restore or the
replace.

### History Point

A tag the server's audit puts on a snapshot it keeps, named
`history/<eventVersion>`, such as the content before and after a run of edits.
Like a restore point, no client can create one, and an editor's Versions menu
leaves it out. `TagName.isReserved` answers for both.

### Asset Room

The collaboration space for one open, editable asset. Accepted editing
commands become domain events. The room uses the asset's live state, which is
released after the room is evicted. A tag room shows the content of one tag
instead and accepts no command.

## Naming boundaries

- Use **backend** for the asset core, which has no networking. Use **server**
  only for something that owns a network `Server`, such as `AssetServer`.
- Use the [asset glossary](../asset/GLOSSARY.md) for **asset**, **asset ID**,
  **asset kind**, and **asset catalog**.
- Use the [event-store glossary](../event-store/GLOSSARY.md) for **event**,
  **actor**, **event stream**, and **checkpoint**.
- Use **lifecycle event** for changes to the asset itself and **domain event**
  for changes inside its kind-specific state.
- Use **replay** for reading history, **fold** for applying it, and
  **projection** for the resulting representation.
- Use **snapshot** for a complete state representation and **checkpoint** for
  a recorded event that lets replay skip earlier history.
- Use **reconciliation** for changes discovered in physical storage.
- Use **content** for an asset's bytes and **asset file** for their decoded
  form. Keep **document** for the live state that commands change in an editor.
