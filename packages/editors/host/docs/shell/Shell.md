# Shell

A shell is a page that frames editor pages, such as the studio, or opens them
in windows of their own. It launches each frame or window with a target,
shares its catalog, console, appearance and preferences with it, and hears
back its state.

On the editor side, `context.shell` is a `ShellChannel` when a shell launched
the page and `null` otherwise. `shell.openAsset(id, reveal?)` asks the shell to
open another asset in its own tab. `shell.framed` is `false` when the page
runs in a window the shell opened.

A shell opens an editor window with `window.open(url, name)`, where `name`
starts with `EDITOR_WINDOW_NAME_PREFIX`. The page takes its launch from its
opener only under such a name. `@jolly-pixel/editor.host/desktop-frame` exports
the prefix for code that cannot load the DOM.

## Window frame

An app that hides the system title bar, such as the desktop app, leaves the
page to draw it. A page in an editor window puts a `<jolly-title-bar>` above
everything else, holding the frame menu and the page's `document.title`, and
sets its `theme-color` to the bar's background. The bar is as tall as
`env(titlebar-area-height)`, so it takes no room where the system draws the
title bar.

The `@jolly-pixel/editor.host/frame` entry exports the pieces for the
shell's own pages:

- `<jolly-title-bar>`: a bar that moves the window, leaves room for the
  window buttons and starts with the frame menu. Its content is slotted and
  ends with an ellipsis when the bar is too narrow.
- `<jolly-frame-menu>`: a button listing the app's actions. It stays hidden
  unless the page has a `window[DESKTOP_FRAME_KEY]`.
- `titleBarInsets(gutter)`: inline padding that keeps clear of the window
  buttons, for a header that serves as the title bar. Set it on an element
  inside a shadow root, not on `:host`: a page reset such as
  `* { padding: 0 }` wins over a host's own padding.
- `followThemeColor(element)`: keeps the page's `theme-color` on the
  element's background until the returned function is called.

`@jolly-pixel/editor.host/desktop-frame` exports `DESKTOP_FRAME_KEY`, the
`DesktopFrame` type and `EDITOR_WINDOW_NAME_PREFIX`, for code that cannot load
the DOM. A `DesktopFrame` lists its menu with `menu()` and runs an item with
`run(id)`.

## Moving between frame and window

`shell.toggleWindow()` posts `jolly-toggle-window`. The shell moves a framed
page to a window of its own, and a page in its own window back to a frame.
The page sends it on Ctrl+Shift+O (⇧⌘O on Apple platforms) and from the
toolbar's window button. `isWindowShortcut(event)` tells the chord apart, and
`windowShortcutLabel()` names it for the platform, so a shell can take the
same chord on its own page. Both take `{ apple }` to name the platform, which
defaults to the running one.

`windowToggle(inWindow)` gives the `icon` and `label` of the control that
moves a page: Open in new window (`pop-out`) while framed, Move back to the
studio (`pop-in`) while in its own window.

## Reveals

A reveal names something the opened editor should show, such as a voxel map
anchor key. `shell.openAsset(id, reveal)` passes it on. The editor reads it
with `shell.onReveal(listener, signal)` once it is ready.

- The shell posts it as `jolly-reveal`. For a frame it has not launched yet,
  it sends the reveal in `jolly-launch`.
- The channel keeps the last reveal that arrives while no listener is set and
  hands it to the next `onReveal()` call.
- A channel has one reveal listener: a later `onReveal()` replaces the
  previous one, and aborting the signal removes it.

## Joins

The shell can open an editor next to a person: it names their person id
(`personKey(peer)`), and the editor goes to their view once. `shell.onJoinPeer(listener, signal)`
reads it.

- The shell posts it as `jolly-join-peer`. For a frame it has not launched
  yet, it sends the person id as `joinPeer` in `jolly-launch`, which the first
  `onJoinPeer()` call receives.
- `StandaloneEditor` hands it to `PeerFollow.page.join(personId)`. An editor
  that binds its presence stack with `bindPeerStack()` reacts as it does to
  a click on that person's avatar, at once or as soon as they are listed,
  for 30 seconds. Other editors ignore the join.

```ts
import { bindPeerStack } from "@jolly-pixel/editor.host";

const unbind = bindPeerStack(presenceStack, peers, (clientId) => {
  frustums.teleportTo(clientId);
});
```

`bindPeerStack(element, source, onSelect)` takes what `bindPresenceStack()` of
`@jolly-pixel/ui` takes and returns the function that unbinds it.

## Follows

The shell can keep an editor on a person's view. `shell.onFollowPeer(listener,
signal)` gives their person id at once, then on every change; `null` means
nobody.

- The shell posts it as `jolly-follow-peer`, or as `followPeer` in
  `jolly-launch` for a frame it has not launched yet.
- `StandaloneEditor` writes it to `PeerFollow.page`. `PeerFrustums` reads it
  and moves the camera with that person's, drawing their pointer.
- The editor stays interactive: locking it is the shell's concern. While it
  follows, the page's root element has a `data-following` attribute, and the
  editor toolbar, the docks and every `jolly-rail` are dimmed.
- An editor with an awake `PeerFrustums` posts `jolly-view-mirrored` with
  `mirrored: true`, and `false` once it is destroyed. An editor without a
  camera that mirrors its view by other means calls `PeerFollow.page.mirror()`
  and calls the function it returns once it stops: the shell is told `false`
  when the last mirror is released. A shell reads an editor that never posts it as mirroring nothing.

`FollowedPeer` resolves the followed person to their connection in a room:

```ts
import { FollowedPeer } from "@jolly-pixel/editor.host";

const followed = new FollowedPeer(room);
followed.watch((clientId) => {
  showFollowed(clientId);
}, signal);
followed.dispose();
```

`watch()` gives the client id at once, then on every change; it is `null`
while nobody is followed or the person is not in the room. `clientId` reads
it. The second constructor argument takes two options:

- `follow`: the `PeerFollow` to read, `PeerFollow.page` by default.
- `publishing`: the presence key of what is followed. A person can have
  several connections in a room, one per editor that loads the asset. The one
  whose presence holds that key is named, and the name moves when another one
  starts publishing it. Without the key, or while none publishes it, the
  first connection is named and kept.

`PeerWatchers` publishes the followed connection under the `watching`
presence key and reads who follows whom in the room:

```ts
import { PeerWatchers } from "@jolly-pixel/editor.host";

const watchers = new PeerWatchers(room, followed);
watchers.watch(() => {
  showWatched(watchers.watched, watchers.byWatched());
}, signal);
watchers.dispose();
```

- `watched` is `true` while a peer follows the local connection.
- `byWatched()` returns a new map from each followed client id to the client
  ids following it.
- `watch()` calls the listener at once, then whenever a peer starts or stops
  following. `dispose()` withdraws the key.

`PeerMirror` shares a piece of editor state, such as the active tool, and
takes the followed person's:

```ts
import { PeerMirror } from "@jolly-pixel/editor.host";

const mirror = new PeerMirror<{ tool: string; }>({
  room,
  decode: (value) => parseToolState(value),
  local: {
    read: () => ({ tool: tools.current }),
    subscribe: (listener) => tools.subscribe("change", listener)
  },
  adopt: (state) => tools.pick(state.tool),
  release: (own) => tools.pick(own.tool)
});
mirror.dispose();
```

- `local.read()` is published under the `mirror` presence key when the mirror
  is created and each time `local.subscribe` fires. Two states are the same
  when their JSON is.
- `decode` is a function returning `undefined` for an unusable value, or a
  zod schema.
- `adopt` receives the followed person's state when following starts, if they
  shared one, then each state they share. It must leave out what the local
  document does not hold.
- `arrivals` is optional. It subscribes a listener to the local document
  gaining content and returns the function that unsubscribes it. Each time it
  fires while following, `adopt` receives the followed person's state again,
  so a state left out earlier is taken once the document holds it. `adopt`
  must then be safe to call twice with the same state.
- `release` receives the state read just before following started, once
  following stops or the person leaves the room.
- `shared(clientId)` returns what a connection shares, or `undefined`. An
  editor uses it to go to a person's view once, without following them.
- `key` is the presence key, `"mirror"` by default. Give another one to a
  second mirror on the same room.

`mirrorPanes()` does it for the tabs of the dock panes:

```ts
import { mirrorPanes } from "@jolly-pixel/editor.host";

const release = mirrorPanes({ room });
```

- It shares the active pane of each group of the page's `jolly-dock-layout`
  under the `panes` presence key, and returns a no-op on a page without one.
  `layout` gives another layout.
- While a person is followed, their active panes show in the groups that hold
  them here, wherever those groups are docked. Nothing is saved: dock sizes,
  collapsed docks, floating windows and the stored layout stay the local
  ones.
- Once following stops, the panes that were active before come back.

## In-eye requests

`shell.startInEye(personId)` posts `jolly-in-eye`: it asks the shell to watch
that person. `bindPeerStack()` offers it as "In-eye" in the context menu of a
person's avatar, when the page runs in a shell.

## Tagged versions

The shell can open an asset on one of its tags, read-only. For a frame it has
not launched yet, it sends the tag in `jolly-launch`; a `tag` in the page URL
wins over it. For a launched frame, it posts `jolly-view`, and the editor
switches to that tag, or back to the current content for `null`, as the
Versions menu does. `shell.onView(listener, signal)` hears each `jolly-view`.

## Profile captures

The shell can ask an editor for a profiler capture, as a golem does through
the studio. It posts `jolly-profile-capture` with a frame count, a time
budget and a `MessagePort` to answer on. The editor renders 10 warm-up
frames, records the frames asked for on its runtime's `captures`, and posts
one `ProfileCaptureReply` on the port: `{ error: null, result }` with the
capture's JSON (`Capture.toJSON()`), or `{ error, result: null }` when the
editor has no runtime, already records, is off screen (its loop is stopped),
or does not finish within `timeoutMs`. `parseProfileCaptureReply(data)`
reads a reply. `shell.onProfileCapture(handler, signal)` sets the one
handler, which `bootStandalone` sets for every editor.

## Snapshots

The shell can ask an editor for a PNG of its view, as a golem does through
the studio. It posts `jolly-snapshot` with `size`, the long edge in pixels,
a time budget and a `MessagePort` to answer on. The editor renders one frame,
then draws its scene again into an off-screen target from a copy of its
camera. That camera is the full-canvas one drawn first, kept at its aspect.
The target is read back and encoded as PNG. Post-processing and HTML overlays
are left out. The editor posts one `SnapshotReply` on the port:
`{ error: null, result }` with the PNG bytes, or `{ error, result: null }` when
the editor has no runtime, is off screen (its loop is stopped), or does not
finish within `timeoutMs`. `parseSnapshotReply(data)` reads a reply.
`shell.onSnapshot(handler, signal)` sets the one handler, which
`bootStandalone` sets for every editor.

`captureImage(renderer, scene, camera, { width, height })` is that render:
4× MSAA, re-rendered until pending shader compiles end (at most 8 rounds),
resolving to PNG bytes. `fitImageSize(aspect, edge)` gives the long side
`edge` and keeps `aspect`, bounded to 1:4 and 4:1; a broken aspect counts
as 1.

## Messages

```ts
// frame → shell
{ type: "jolly-ready" }
{ type: "jolly-open-asset", target: string, reveal?: string }
{ type: "jolly-toggle-console" }
{ type: "jolly-toggle-window" }
{ type: "jolly-session-refused" }
{ type: "jolly-unsaved", unsaved: boolean }
{ type: "jolly-editor-state", state: EditorState }
{ type: "jolly-view-mirrored", mirrored: boolean }
{ type: "jolly-in-eye", personId: string }
{ type: "jolly-update-preferences", scope: string, patch: PreferenceOverrides }
{ type: "jolly-notification", id: string, notification: NotificationInit }
{ type: "jolly-notification-update", id: string, patch: NotificationPatch }
{ type: "jolly-notification-dismiss", id: string }

// shell → frame
{
  type: "jolly-launch",
  target: string,
  tag?: string,
  reveal?: string,
  joinPeer?: string,
  followPeer?: string,
  appearance?: Appearance,
  identity: { username: string; peerId: string; avatar?: string; } | null,
  socket?: string,
  preferences: Record<string, PreferenceOverrides>,
  project?: ShellProjectJSON,
  visible: boolean,
  ports: { catalog?: MessagePort; console?: MessagePort; }
}
{ type: "jolly-appearance", appearance: Appearance }
{ type: "jolly-preferences", scope: string, overrides: PreferenceOverrides }
{ type: "jolly-session-renewed" }
{ type: "jolly-reveal", key: string }
{ type: "jolly-join-peer", personId: string }
{ type: "jolly-follow-peer", personId: string | null }
{ type: "jolly-view", tag: string | null }
{ type: "jolly-project", project: ShellProjectJSON }
{ type: "jolly-visibility", visible: boolean }
{ type: "jolly-profile-capture", frames: number, timeoutMs: number } // with a reply port
{ type: "jolly-snapshot", size: number, timeoutMs: number } // with a reply port
```

The frame's list is the `FrameMessage` union. The shell's list is
`LaunchMessage`, then the `ShellMessage` union of what follows the launch.
`parseFrameMessage(data)`, `parseLaunchMessage(data)` and
`parseShellMessage(data)` return the message, or `undefined` when it is not
one. `ShellCommand` is a `FrameMessage` other than `jolly-ready` and the
notifications.

- The frame posts `jolly-ready` and waits one second for `jolly-launch` from
  an allowed origin. An invalid `tag`, `reveal`, `appearance`, `identity`,
  `socket`, `preferences`, `project` or `ports` field is dropped, not the
  whole launch.
- The frame's page stays hidden while it waits, then shows in the launch
  appearance, so it never paints its own theme or density first. It also
  shows when no launch arrives in time.
- With `identity`, the frame joins as that peer instead of prompting, so every
  frame shares the shell's name and presence color. `avatar` is the
  same-origin path of the peer's uploaded avatar.
- `socket` is the absolute URL of the project's sync socket, read as
  `shell.socket`. The frame joins its rooms there instead of `/ws-sync` at its
  origin's root, which a server hosting each project under `/p/<slug>/` does
  not answer.
- `shell.onAppearance(listener, signal)` calls the listener with the latest
  appearance at once, then with each `jolly-appearance`.
  `shell.onPreferences(listener, signal)` calls it once per scope with the
  latest overrides, then with each `jolly-preferences`.
  `shell.onProject(listener, signal)` calls it with the latest
  [project settings](#project-settings), then with each `jolly-project`.
  `shell.onVisibility(listener, signal)` calls it with whether the shell
  shows the frame, then with each change `jolly-visibility` carries. The latest
  values start from the launch, so a listener added late misses nothing.
- `visible` is `false` when the shell hides the frame, as for a tab in the
  background, and a missing or invalid value reads as `true`. A framed editor
  passes it to [`EditorVisibility`](../viewport/EditorVisibility.md), so peers
  stop seeing its camera while nobody looks at it. A shell that opened the
  editor in a window of its own sends no `jolly-visibility`: the window's own
  page visibility applies.
- `jolly-editor-state` reports the
  [page state](../boot/bootStandalone.md#page-state). `jolly-unsaved` reports
  `true` as soon as the frame has unsaved changes, and `false` once they have
  stayed saved for 400 ms, so steady editing does not flicker the tab.
- `jolly-update-preferences` carries one change. The shell validates it, stores it,
  and pushes the scope's overrides to every frame as `jolly-preferences`,
  sender included. On a refused patch it pushes its own overrides, so the
  frames drop the refused values.
- `jolly-session-refused` is posted when the server refuses the frame's session.
  The frame reconnects on `jolly-session-renewed` and keeps its rooms and
  pending changes.

## Notifications

`ShellChannel` is a `Notifier` from `@jolly-pixel/ui`:
`shell.notify(init)` posts `jolly-notification`, and the returned handle posts
`jolly-notification-update` and `jolly-notification-dismiss` under the same id.

- Ids are unique per frame, so the shell keys them by frame.
- The shell sets `source` to the frame's name, replacing any the frame sent.
- Under no shell, [`context.notifications`](../contract/EditorDefinition.md#context)
  is a `NotificationQueue` shown by a `jolly-notifications` stack in the page.

## Catalog port

`CatalogShare` serves the shell's catalog to frames, so they do not join the
catalog room themselves:

```ts
const share = await CatalogShare.open(client, { timeoutMs: 5_000 });
const channel = new MessageChannel();
const stop = share.serve(channel.port1);

const launch: LaunchMessage = {
  type: "jolly-launch",
  target,
  appearance,
  identity: null,
  preferences: {},
  ports: { catalog: channel.port2 }
};
frame.contentWindow.postMessage(launch, origin, [channel.port2]);
```

Each port gets the shell member's catalog rights and a snapshot, then every
catalog message and each change of rights, so `CatalogClient.can` answers in
the frame. A command the catalog room refuses rejects in the frame that sent
it. `stop()` closes one port; `share.dispose()` closes them all.

## Console port

With `ports.console`, the frame serves its console namespaces on that port.
The shell shows them with `FrameConsoles`:

```ts
const consoles = new FrameConsoles({ commands });

const disconnect = consoles.connect(tabId, port);
consoles.focus(tabId);
```

- Only the focused frame's namespaces show.
- Connecting an id again replaces its port, which is how a reloaded frame
  takes over.
- A frame namespace whose name the shell already uses stays hidden.

`mountConsole({ parent?, storage?, appearance?, logger? })` gives the shell
page the same console as an editor page: a `CommandConsole` behind Ctrl+K,
with the `theme` and `density` root variables written to `appearance`.

## Project settings

The project settings the shell shares with every editor.

```ts
interface ShellProjectJSON {
  layers: LayerNamesJSON;
  runtimeOptions: RuntimeOptions;
}

type RuntimeOptions = Readonly<Record<string, unknown>>;

class ShellProject {
  static readonly DEFAULT: ShellProject;
  readonly layerNames: LayerNames;
  readonly runtimeOptions: RuntimeOptions;
  constructor(json: ShellProjectJSON);
}
```

- `runtimeOptions` holds the kind package options marked `runtime` that the
  project sets, at their path in the package's options: a voxel map option
  is under `voxelmap`. An option the project leaves unset is absent, so a
  reader applies its own default.
- Without a project in the launch, `DEFAULT` applies: unnamed layers and no
  runtime options.
- The host writes `runtimeOptions` to `world.context.runtimeOptions` of an
  editor that has a runtime, so what it draws follows the project.

## Layer names

The project's names for its render and collision layers, as the shell sends
them. Without names in the launch, every layer is unnamed.

```ts
type LayerSet = "render" | "collision";
type LayerNamesJSON = Record<LayerSet, string[]>;

class LayerNames {
  static readonly NONE: LayerNames;
  constructor(json: LayerNamesJSON);
  names(set: LayerSet): Record<number, string>;
  toJSON(): LayerNamesJSON;
}
```

- Each array holds names by layer index, from 0; `""` or a missing entry is an
  unnamed layer. Names are trimmed; the constructor copies the arrays and
  `toJSON` returns copies.
- `names` returns the named layers of one set by index, the shape
  `jolly-layer-grid`'s `names` takes.

## Appearance

`PageAppearance` reads and writes theme and density on every `jolly-scope`
element under a root, `document` by default.

```ts
class PageAppearance implements Appearance {
  constructor(root?: ParentNode);
  theme: ThemeMode;
  density: Density;
  apply(appearance: Appearance): void;
  watch(listener: (appearance: Appearance) => void, signal: AbortSignal): void;
  toJSON(): Appearance;
}
```

The setters throw when no scope exists; `apply` does nothing then.

## Offline

`withOfflineFallback({ message, online, offline })` runs `online` and, when
the server cannot be reached, shows the Retry or Work offline dialog of
[`bootStandalone`](../boot/bootStandalone.md#startup).

`openOfflineBackend({ project, name? })` from
`@jolly-pixel/editor.host/offline` runs the asset back-end in the page, or
joins the tab that already owns the data. `backend.connect().client` feeds a
`CatalogShare`, and `offlineQuery(name)` gives the query that opens editor
frames on the same data:

```ts
const backend = await openOfflineBackend({ project, name: "studio" });
const share = await CatalogShare.open(backend.connect().client);
const editorQuery = offlineQuery("studio"); // { offline: "studio" }
```

The project's `serve(backend)` runs only in the tab that owns the data, so
that tab alone answers what needs the back-end itself, such as builds.

`joinOfflineBackend({ name?, observer? })` only joins the owning tab, and
never runs a back-end of its own. With `observer: true`, its connections
claim `observer` in their peer profile, so collaborator lists leave the page
out.

## Other helpers

- `readDebugLogger()` builds the [debug logger](../boot/bootStandalone.md#debug-logging)
  from `location.search` and `localStorage`.
- `registerKindIcon(descriptor)` registers an asset kind's icon as
  `kind:<kind>` and returns that name, or `undefined` when the kind has none.
- `askImportConflictPolicy(plan)` asks how an archive import handles existing
  assets, `null` when dismissed.
