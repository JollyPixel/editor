# EditorDefinition

The class an editor passes to [`bootStandalone`](../boot/bootStandalone.md). Its
statics describe the editor, and `mount` builds it from a connected session.

```ts
class VoxelModelEditor {
  static readonly accepts = VOXEL_MODEL_KIND;
  static readonly identity = { title: "Join voxel model" };
  static readonly kinds = [TEXTURE_DOCUMENT_KIND];

  static createRuntime(logger: HostLogger): Promise<EditorRuntime> {
    return EditorRuntime.create("#canvas", { logger });
  }

  static async mount(context: RuntimeEditorContext): Promise<VoxelModelEditor> {
    // ...
  }

  readonly ready: Promise<void>;
  readonly session: EditorSession;
  readonly runtime: Runtime;

  dispose(): void {
    this.#teardown.run();
  }
}
```

## Definition

```ts
type EditorDefinition<THandle extends EditorHandle> =
  | PageEditorDefinition<THandle>
  | RuntimeEditorDefinition<THandle>;

interface PageEditorDefinition<THandle extends EditorHandle> {
  readonly accepts: string;
  readonly identity: { title: string; };
  readonly kinds: Iterable<AssetDocumentKind<unknown>>;
  readonly archive?: EditorArchiveLabels;
  mount(context: EditorContext): Promise<THandle>;
}

interface RuntimeEditorDefinition<THandle extends EditorHandle>
  extends Omit<PageEditorDefinition<THandle>, "mount"> {
  createRuntime(logger: HostLogger): Promise<EditorRuntime>;
  mount(context: RuntimeEditorContext): Promise<THandle>;
}
```

- `accepts` is the asset kind of the target. A target of another kind is
  refused.
- `identity.title` titles the username prompt.
- `kinds` lists the [document kinds](../lease/AssetLeases.md#document-kinds)
  the editor leases. Reuse the same kind objects everywhere.
- `archive` names the downloads of [`context.archives`](../session/Archives.md).
- `createRuntime` is optional. The host calls it before the session opens, so
  the renderer starts while the page connects, and reuses the
  [`EditorRuntime`](../runtime/EditorRuntime.md) on every switch. `mount`
  then receives a `RuntimeEditorContext`.

## Context

```ts
interface EditorContext {
  session: EditorSession;
  toolbar: EditorToolbarSources;
  access: EditorAccess;
  shell: ShellChannel | null;
  logger: HostLogger;
  commands: CommandConsole;
  lantern: Lantern;
  preferences: Preferences;
  keyboardLayout: KeyboardLayoutStore;
  archives: EditorArchives;
  notifications: Notifier;
}

interface RuntimeEditorContext extends EditorContext {
  runtime: EditorRuntime;
}
```

- `session` is the [session](../session/EditorSession.md) on the target.
- `toolbar` goes to the [editor toolbar](../ui/EditorToolbar.md).
- `access` follows what the member may write. See [Access](#access).
- `shell` is `null` unless a [shell](../shell/Shell.md) framed the page.
  Hide what only a shell can do when it is `null`.
- `logger` is the `editor` namespace of the
  [debug logger](../boot/bootStandalone.md#debug-logging).
- `commands` is the page [console](#console).
- `lantern` holds the page [tours](#tours).
- `preferences` holds the user's [preferences](../preferences/Preferences.md).
  Every watch made through it stops when the editor is disposed.
- `keyboardLayout` labels shortcuts with the characters the user's keyboard
  prints.
- `archives` holds the export and import flows of the
  [archives](../session/Archives.md).
- `notifications` raises notification chips. Under a shell they show in the
  shell's stack (see [Shell](../shell/Shell.md#notifications)); otherwise in a
  `jolly-notifications` stack in the bottom-end corner of the page, mounted in
  its first `jolly-scope`.

## Access

`context.access` builds the `RoomGrants` an editor reads to enable or refuse
its edits.

```ts
const grants = context.access.target(MAP_CAPABILITY_TABLE);
const blockset = context.access.follow(lease.room, BLOCKSET_CAPABILITY_TABLE);

grants.current.has("voxels");
```

- `target(table)` follows the target's room and is released on unmount. Call
  it once: a second call throws. The toolbar shows a View only badge while
  these grants are empty.
- `follow(room, table)` follows any other room the editor writes to, such as a
  dependency. The caller owns these grants: call `dispose()` when it stops
  using that room.
- When the server refuses a write in any followed room, one error notification
  says the change was not saved. Further refusals in the next four seconds
  raise none.
- `viewOnly` is `true` while the target's grants are empty; `change` fires when
  it may have changed.

## Handle

```ts
interface EditorHandle {
  readonly ready: Promise<void>;
  readonly session: EditorSession;
  readonly runtime: Runtime | null;
  readonly hostedRuntime?: HostedRuntime | null;
  dispose(): void;
}
```

- `ready` resolves once the target is loaded and the scene has awoken. The
  host disposes the handle when it rejects.
- `runtime` is `null` for an editor without a 3D view.
- `hostedRuntime` is for an editor without `createRuntime` that shows a 3D
  preview of its own: set it to the preview's `EditorRuntime` so the shell can
  capture it and give it the project's runtime options.
- `dispose()` releases only what `mount` built: leases it opened, bindings,
  console registrations and listeners. It must not dispose `context.session`
  or the runtime, which the host owns and a switch reuses.

### Teardown

`mount` collects its release steps in a `Teardown` from `@jolly-pixel/utils`
and calls `run()` from `dispose()`. A `mount` that throws halfway calls
`unwind(error)` to release what it built so far and rethrow the error.

## Console

`context.commands` is one `CommandConsole` per page, opened with Ctrl+K. An
editor registers its features in `mount` and unregisters them in `dispose()`:

```ts
const features = registerConsoleFeatures(context.commands, [brushConsole], editing);

// in dispose()
features.unregister();
```

The host already registers these namespaces, so an editor must not reuse them:

- `archive`: `/archive.export`, `/archive.import` and `/archive.reset`.
- `runtime`: `stats`, `viewHelper` and `metrics`, for an editor with
  `createRuntime`.
- `tour`: `/tour.list`, `/tour.start <id>`, `/tour.welcome` and
  `/tour.reset [id]`.
- `peer`: `/peer.invite` and `/peer.stop`, in the tab that owns persistent
  offline data.
- The root variables `theme` and `density`.

## Tours

`context.lantern` is one `Lantern` per page. Register tours in `mount` and
release them in `dispose()`. Once the editor is ready, `greet(welcome)` shows
its `Welcome` to a user who never picked a path, or offers the next tour
of the course they picked. `offer(tour)` starts a tour for users who never saw
it, such as when a pane first opens. Nothing is offered while
`navigator.webdriver` is set or before the welcome is answered.
Once the user skips an offered tour or picks a path without tours, an offer
shows a notification instead, until `/tour.reset` runs without an id.

```ts
const releases = MAP_TOURS.map((tour) => context.lantern.register(tour));
await editor.ready;
releases.push(context.lantern.greet(welcome));

// in dispose()
for (const release of releases) {
  release();
}
```

The toolbar's Tours menu lists the welcome above the tours, and
`/tour.welcome` shows it again.

`REPLAY_TOUR_STEP` is a closing step that points at the toolbar's Tours
button:

```ts
const basics = new Tour({
  id: "voxel-map.basics",
  version: 1,
  title: "Voxel map basics",
  steps: [welcome, blocks, REPLAY_TOUR_STEP]
});
```

## Errors

An error thrown by `mount` is rethrown after the session is disposed.
