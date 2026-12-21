# Following people

Three ways to reach another person from a list of users: see what they have
open, join the editor they are in, or watch as them ("in-eye"). The decisions
below were taken on 2026-12-20 and are settled. All of it is built except the
sound editor and the Markdown view: see "Left to do".

## Decisions

### The three entries

- **Opened editors…** opens a live popover beside the Users pane, level with
  the user row, which stays visible.
  - One row per open editor, in their tab order; the active one is marked
    **Editing**.
  - Hovering a row shows **Join**, or **Go to** when I already have the asset
    open.
  - The header says where they are when it is not an editor ("on Home"), and
    holds an **In-eye** button.
  - Assets I cannot open are counted, never named.
- **Join active editor** opens the asset as a normal tab of mine and places me
  at their view once. After that I am free: it is "go to them", not "follow
  them".
  - Greyed with its reason when it cannot work: "Offline", "On Home",
    "Not in an editor", "No access".
  - Joining a background editor lands on the view they have in it when it is
    known, otherwise on my own.
- **In-eye** is a studio-level, locked mode that follows the person.

### Where the entries appear

- **Users pane:** all three, above the admin actions, for every role. Greyed
  for offline members, absent on my own row. Agents get them too.
- **Editor presence stack:** go to their view (a click on the avatar, which
  predates this work) and In-eye.
- **Asset details avatars:** unchanged.

### In-eye

- **What it follows:** the person, across tabs and across their windows. Their
  location is the window that last had their input; going idle moves nothing.
  A guest in two tabs stays two people.
- **What it mirrors:** their view, pointer, selection, active tool, active
  sub-item (texture tab, layer, inspected actor) and the active tab of each
  pane group. Not where their panes are docked, their dock sizes, dialogs,
  popovers or preferences.
- **Tabs:** an editor tab opened by following closes when they close theirs
  (decided on 2026-12-21). Such a tab opens past my tab limit and never
  closes one of mine.
- **Lock:** the editor area is read-only: no camera, tool, edit or tab switch.
  Input there pulses the Stop control. Chat, the Users pane and notifications
  stay usable.
- **End:** Stop, `Esc`, the person going offline or leaving the project, or
  the person removing me.
- **On Stop:** I stay where they are, with control. My earlier tabs are
  intact; tabs opened only by following are closed, except the current one. My
  own tool comes back and the selection is cleared.
- **Non-editor pages:** my studio goes to Home, Settings and Play with them. I
  can scroll and read, not act.
  - Settings shows my own data, on their section only when my role can see it.
  - Play starts no run of mine: it says "Thomas is playing" and offers "Stop
    following and play". On Stop I stay on my own Debug page.
- **No access:** a waiting state ("in an asset you can't open") until they
  come back. I never see beyond my role.
- **Look:**
  - A frame around the whole window in their presence colour.
  - A pill at the top: avatar, "Watching Thomas", the status when there is
    one, and Stop with `Esc`.
  - Their pointer drawn with their name.
  - My toolbars and panels look inert. Colours of the content are untouched.
- **Being followed:** an eye indicator with the avatars of everyone seeing my
  view, indirect watchers included. I can stop any of them. No approval
  prompt.
- **Chains:** following someone who follows someone passes through
  ("Watching Thomas → Alice"), in Thomas's colour, and falls back to Thomas's
  own view when he stops.
- **Loops:** refused. The entry is greyed with "Is watching you".
- **Agents:** can be followed, cannot follow.
- **Editors that mirror nothing yet:** I am still taken into them, locked,
  and the pill says "view not synced in this editor".

### Out of scope

- "Invite to watch me": the likely next feature, a notification that starts
  the same in-eye on accept.
- Admins forcing others into in-eye.
- Mirroring a Play session.
- Previews or thumbnails in the popover.
- A pinned panel that keeps monitoring someone.

## What each editor mirrors

Besides the camera and the pointer:

- **voxel-map:** tool, select mode, layer or object, block, blockset tab.
  Their marquee needs no mirror: it is drawn as any peer's.
- **scene:** gizmo mode and space, selected actors, inspected component.
- **voxel-model:** tab, transform mode and space, selected block, edited
  material, animation set and clip.
- **terrain:** tool, brush size, material, selected point of interest.
- **model viewer:** nothing more, it has no tool.

The editors without a camera mirror this instead:

- **script, text, shader:** the scroll position of the code, by whole lines
  and columns. Their caret and selection need no mirror: they are drawn as
  any peer's.
- **pixel-art:** texture tab, the texture point at the centre of the canvas,
  zoom, tool. Their cursor, strokes and selection are drawn as any peer's.

## How it works

### Presence

- Each studio publishes one value in the catalog room
  (`server/src/presence/openAssets.ts`): its open tabs, the focused asset, the
  `place` it shows otherwise (a shell page id), `activeAt` (last tab change or
  window focus), `watching` (a person id) and `dismissed` (person ids).
- A person id is `personKey(peer)`: the account id, an agent's token id, or
  the client id for a guest.
- `studio/src/catalog/Whereabouts.ts` merges a person's connections: the most
  recent `activeAt` gives the active editor, the place and whom they watch;
  the others add their open editors.
- `studio/src/catalog/CatalogPresence.ts` publishes and reads it:
  - `showTabs()` and `takeAttention()` publish; `Studio` calls the second on
    window focus.
  - `shows(assetId)` for my own tabs, `watch(personId | null)`,
    `dismiss(personId)`.
  - `people` is the other people as of the last change
    (`studio/src/catalog/People.ts`): `whereabouts(personId)`,
    `trail(personId)`, which walks who watches whom down to the person who
    drives the view, and `watchesLocal(personId)` and `watchers()`, which
    read it backwards.
- Only `openAssets()` in the server decides that a studio publishes a focused
  asset or a place, never both. A place can come with a `section`: `Studio`
  gives the Settings section, and `StudioSettings` tells it of each change
  with `settings-section-change`.

### Menu and popover

- `studio/src/shell/users/OpenedEditors.ts` resolves a `Whereabouts` against
  my catalog: rows, the count of unreadable assets, the place label.
- `PersonMenu.ts` builds the three entries with their refusals, and `run()`
  carries out the one that was picked.
- `OpenedEditorsPopover.ts` is `studio-opened-editors`; `UsersPane.ts` puts
  the entries above the admin menu.
- They ask for things with two bubbling events: `asset-open` (with
  `joinPeer`) and `in-eye-start`.

### Join

- `StudioSession.openAsset(id, { joinPeer })` opens the tab, then
  `EditorFrame.joinPeer()` posts `jolly-join-peer`, or puts `joinPeer` in the
  launch of a frame that has not started.
- In the editor, `StandaloneEditor` hands it to `PeerFollow.page.join()`
  (`editors/host/src/shell/PeerFollow.ts`). Every editor binds its presence
  stack with the host's `bindPeerStack()`, which calls the editor's
  avatar-click callback for that person at once, or as soon as they are
  listed (`AwaitedPerson.ts`, 30 seconds of patience).
- So a join does what a click on their avatar does: the 3D editors teleport
  the camera, the sound editor listens to them, the script editor reveals
  their caret, the pixel-art editor shows their texture at their framing.
  No editor has join code of its own, and the presence stack element is not
  involved.

### In-eye

- `studio/src/shell/following/InEye.ts` is the mode. On each presence change
  it reads the trail, resolves it to a `Destination` (`Destination.ts`: an
  asset with its driver, a followed place, no access, or elsewhere) and goes
  there through `InEyeStudio`, which `StudioSession` satisfies. The pill's
  status comes from the same destination. It ends itself when they go
  offline, dismiss me or start watching me.
- `Destination.ts` lists the places that are followed (Home, Settings,
  Docs, Debug). On the Debug page, which Play opens, `playingAt()` is true:
  `Studio` renders `studio-playing-notice` (`PlayingNotice.ts`) there in
  place of the Debug page, with "Stop following and play".
- A page opened by following is closed on Stop like an editor tab, unless it
  is the current one.
- On each presence change, `InEye` closes the editor tabs it opened that the
  driver's `Whereabouts.open` no longer lists, except the one shown. It opens
  them with `evicts: false`, so `EditorTabs` goes past its cap instead of
  closing a tab. Pages are not listed in presence and only close on Stop.
- A place and its section go to the `openPlace` callback of `InEye`:
  `Studio` opens Settings on the section when its own sections hold it.
- `Studio.ts` owns the mode. While watching, `#studio-header` is `inert` and
  dimmed, and `#editor-frames` is `inert` only while an editor tab is shown.
  On Home and the pages, `InEyeLock.ts` refuses presses, clicks, drags and
  keys in the capture phase and leaves the wheel alone; it spares the pill,
  the chat, the notifications, the Users pane and the playing notice. The
  scroll keys pass when their target is not a control. An asset opened from
  a spared element stops in-eye first.
- An editor posts `jolly-view-mirrored` once its `PeerFrustums` is awake.
  `EditorTabs.viewUnsynced()` is true for a ready editor that did not, and
  `InEye.refresh()` puts it in the pill.
- `jolly-in-eye` from a frame starts in-eye: `bindPeerStack()` offers it in
  the context menu of an avatar (`jolly-peer-context-request` of
  `jolly-presence-stack`, `offerInEye.ts`). `PeerFollow.page` carries it and
  `mirrors` to the shell `StandaloneEditor` connected it to.
- `InEyeFrame.ts` is `studio-in-eye` (frame and pill); `Watchers.ts` is
  `studio-watchers` (the eye in the header).
- `StudioSession.followPeer()` posts `jolly-follow-peer` to a frame.
  `StandaloneEditor` writes it to `PeerFollow.page`. `FollowedPeer`
  (`editors/host/src/shell`) resolves that person to their connection in the
  editor's room. A person has one connection there per editor that loads
  the asset (a scene showing a voxel map is in the map's room): it takes the
  one that publishes what is followed, the camera pose for `ViewFollow` and
  the mirror key for `PeerMirror`. An editor left behind is told to stop
  following at once.
- `PeerFrustums` creates a `ViewFollow` (`editors/host/src/viewport`),
  which lands on the followed camera, then glides to each new pose
  (`CameraChase.ts`). Each 3D editor gives it its `teleport` as an option;
  the avatar click goes through the same one with `teleportTo(clientId)`.
- `PeerWatchers` (`editors/host/src/shell`), owned by `ViewFollow`,
  publishes the followed connection under the `watching` presence key of
  the editor room and reads who watches whom. A chain needs nothing more:
  the studio hands the editor the person at the end of the trail.
- `PeerFrustums` gives it to `PeerFrustumSync.showWatchers()`: the label in
  `@jolly-pixel/three` draws one dot per watcher on the name box.
- `PeerPointer.ts`, owned by `ViewFollow`, shares the pointer over the
  canvas while `PeerWatchers` says someone watches, and draws the followed
  person's with their name.
- `PeerMirror` (`editors/host/src/shell`) shares one state object per editor
  under the `mirror` presence key, adopts the followed person's, and hands
  back the state held before. Each editor declares its state next to its
  collaboration: `voxel-map/src/boot/mirrorView.ts`,
  `scene/src/collaboration/mirrorView.ts`,
  `voxel-model/src/collaboration/mirrorView.ts`,
  `terrain/src/boot/mirrorView.ts`. Scene and voxel-model clear the
  selection on release; voxel-map and terrain give back the layer, block and
  material, which are never empty there.
- `mirrorPanes()` (`editors/host/src/shell`) is a second `PeerMirror`, under
  the `panes` presence key: the active pane of each group of the page's
  `jolly-dock-layout`. It adopts with `DockLayout.previewPanes()`, which
  saves nothing, and gives mine back with `showPane()`. Scene, model and
  terrain call it from their boot, voxel-map and voxel-model from
  `EditorShell.adoptEditing()`.
- `mountFollowingLook.ts` sets `data-following` on the editor page and dims
  `jolly-editor-toolbar` and `jolly-dock`. The floating toolbars are
  `jolly-rail` in shadow roots: it sets `--jolly-rail-opacity`, which they
  read, and resets it inside a dimmed dock.
- The terrain mirror takes their brush with `SculptSettings.preview()`,
  which stores nothing.
- An editor without `PeerFrustums` holds `PeerFollow.page.mirror()` itself,
  next to its `PeerMirror`, and goes to a person's view on an avatar click
  or a join with `PeerMirror.shared(clientId)`.
  - `script/src/collaboration/mirrorView.ts` shares `ScriptCode.codeScroll`
    on `code-scroll` and scrolls with `adoptScroll()`. On Stop I stay where
    they were. An avatar click reveals their caret (`ScriptCode.showPeer()`).
  - `pixel-art/page/src/collaboration/ViewMirror.ts` shares
    `PixelArtCanvas.framing` of the active texture, at most every 50 ms, and
    sets it on mine. On Stop my tool comes back and the view stays. The page
    has a presence stack fed by `RoomPeers`; an avatar click goes to their
    texture and framing.

## Left to do

- **A two-account pass in a browser** for what was never checked there:
  chains, stopping a watcher, the tool and selection mirrors, the camera
  smoothing, the Play notice, the Settings section, the dimmed look, the
  scroll keys, the watcher dots, the pointer starting when a watcher arrives,
  the 3D editors other than voxel-map, agents.
- **Step 3, what remains:** the playhead in sound, and the Markdown visual
  view of a text asset, which hides the code and scrolls on its own.
- **A look at the pixel-art presence stack** in a browser: it sits at the
  top right of the page and was never seen next to the texture tabs.

Known gaps in what is built:

- An editor popped out in a window of its own counts as open, never as the
  active one: the window publishes nothing.
- Joining a background editor only lands on their view when they are
  connected to it.
- `PeerFrustums` following a camera has no automated test: the frustums need
  a real 2D canvas, which the unit tests do not have.
- A join in a 3D editor waits for the person to be listed, not for their
  camera pose: a pose that arrives later is missed.
- A mirrored state that names something my document does not hold yet, such
  as a layer they just created, is skipped and not retried when it arrives.
- When my role cannot see their Settings section, I stay on my own.
- A text asset shown in the Markdown visual view reports its view as
  mirrored although only the hidden code scrolls.
- In pixel-art, only the room of the texture the editor was opened on
  carries the mirror: a person seen through another texture tab is not
  followed there. Brush size and colours are not mirrored.
- After Stop I can hold one tab more than my limit: the next asset I open
  then asks to close two.
- Their active pane stays hidden when its dock is collapsed on my side, and
  a pane group they add after opening is shared only from their next tab
  change. The sound, texture and environment editors do not mirror panes.
- The pane mirror was never seen in a browser with two accounts.
- With its four tests in parallel, `following.e2e.ts` sometimes loses the
  join test to the editor's one-second launch timeout: the frame falls back
  to its "Join voxel map" dialog. It passes alone.

The browser test is `test/e2e/following.e2e.ts`, run with
`pnpm exec playwright test following --project studio`.
