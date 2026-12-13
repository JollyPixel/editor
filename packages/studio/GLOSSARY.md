# Studio glossary

This glossary defines the vocabulary of `@jolly-pixel/studio`. Launch,
session and target are the editor host's words, see the
[editor host glossary](../editors/host/GLOSSARY.md). Asset room and asset
kind handler are the asset server's, see the
[asset-server glossary](../asset-server/GLOSSARY.md).

## Terms

### Studio

The app. One studio process opens exactly one project.

### Project

An asset root on disk plus its configuration, `.jollypixel/project.json`,
which lists its editor packages and kind packages, and its `id`. The
`JOLLY_PROJECT` environment variable picks it, defaulting to
`packages/studio/project/`; `JOLLY_PROJECTS` picks a folder of them instead,
each served under `/p/<slug>/`, its folder name. The dev server hosts
`packages/studio/projects/` when neither is set.
Its packages resolve from its own `node_modules` before the studio's.

### Seed

The assets written into a project root that lacks them, from
`createStudioSeed`. A seed entry never overwrites an existing path. The seed
includes the root `README.md` the Home page renders, with a short JollyPixel
presentation.

### Shell

The studio page: the header with the project switcher, the tab strip, Play,
the header actions and the account, and the workbench below it
that shows Home or one editor frame. It holds data only and never loads a
kind handler or editor code.

### Project switcher

The `<studio-project-switcher>` button that starts the header when the server
hosts several projects: it names the open project, and its menu goes to the
projects page or to another project of the signed-in account. The page title
starts with the project's slug too. On a single-project server, or offline,
it is gone.

In the desktop app the header is the window's title bar: it moves the
window, leaves room for the system's window buttons and starts with the
frame menu, the button listing the app's actions. Pages without the header,
such as the projects page, put a `<jolly-title-bar>` on top instead.

### Projects page

The `<studio-projects>` page at `/projects/` of a server hosting several
projects. It shows the signed-in account's projects, and to everyone the
listed projects: those whose admins turned on Listed in Settings › Project › General.
Joining a listed project is how a newcomer creates an account; the project's
join mode decides whether it opens at once or waits for an admin. While the
server has no owner, the page offers only to create the owner account, with
the master password when the server has one.

### Header actions

The `<studio-header-actions>` buttons between Play and the account, on every tab:
Search opens the console, Export opens the export dialog, Docs opens the
Docs tab, Settings opens the Settings tab, and the chat button toggles the
golem chat. Offline, the chat
button is gone.

### Export dialog

The `<studio-export-dialog>` the Export action opens. Its tiles are the
export targets: Web (the game export), Desktop and Android (disabled until
they are built) and Project (the sources archive, disabled offline). A target the project
cannot export yet, such as Web without a default scene, says why and links to
the setting. The Web target offers Include every asset, for scripts that load
an asset no scene uses. The dialog reopens on the last target and asset choice
picked in this browser and renames the download when the file name field is
filled. Export closes it and shows a loading notification until the download
starts or fails.

### Home

The fixed first tab and the `<studio-home>` page it shows: the asset browser
in the asset dock, and the root `README.md` rendered as Markdown, or a button to
create it when the project has none. Icons above it open the website and
social links set in Settings › Project › General; links to well-known
platforms show their logo.

### Docs tab

The `<studio-docs>` page: the README and `docs/` pages of the packages a
script imports, built into the studio. Each package is a book: the menu shows
one book at a time, and its filter searches page titles across every book. A
link to another of these pages opens it in the tab; a link to any other page
does nothing. The last page read is kept per browser. The `docs open` console
command opens it on a page.

### Debug tab

The `<studio-debug>` page, which Play adds to the tab strip and focuses once
the game window opens. While it is active, Play's current scene stays the one
it was launched from. It lists what the game window
reports: console calls, engine log entries and uncaught errors, each run
starting with the scene it played. Identical messages in a row merge into one
counted row; past 1,000 rows, the oldest are dropped. A frame in a project script links to that script at its source
line. The log stays in memory, keeps earlier runs unless the "Clear the debug
log on Play" preference is on, and the tab is not restored after a reload. The
tab shows a failed marker while its log holds an error. After "Play with
profiler", a profiler card above the log shows the game's live metrics; Record
captures them, with the game's render passes and long frames, until Stop, then
downloads a Chrome trace.

### Asset browser

The `<asset-browser>` element in the asset dock on Home: the kind filter, the
asset actions, the tree of catalog records and the details of the selection.
The details start with the asset's preview image when its kind has one.
New asset adds a draft row to name first: the asset is created once the name
is committed, so its kind can build it from that name. Escape drops the row.

### Occupant

A person or agent with an asset open, read from the `openAssets` presence
each shell and golem publishes on the catalog room: its open tabs, and the
focused one. The tree draws a dot of the occupant's color on the asset's row,
full when focused and faded otherwise. The details list the occupants, and the
delete dialog names them. The viewer's own window, and editors opened outside
a shell, are not counted.

### Folder

A directory of the asset source, listed by the catalog room. It stays, empty
or not, until it is deleted: moving its last asset out keeps it. Renaming or
deleting one sends one catalog command per asset under it, then one per
folder.

### Companion

An asset nested under another in the tree: same folder, same name before the
first dot, and referenced by that other asset, its owner
(`overworld.blockset.json` under `overworld.voxelmap.json`). An owner cannot be
collapsed, so its companions always show. Renaming or moving the owner takes
its companions
along; deleting it offers to delete them too. The pairing is derived from
paths and dependency edges, never stored.

When the project already has assets of a companion kind, naming a new owner
opens a dialog: create a new companion, the default, or pick an existing
asset, the ones most used by owners of the same kind first. A picked asset is
linked instead of creating a companion, and an asset shared by several owners
is never nested under any of them.

### Kind filter

The button group above the tree. A kind shows only its assets, their
companions, and the folders that lead to them. A folder created while it is
active stays shown until the kind changes. The choice is kept per browser.
It offers a kind once the project has an asset of it, unless the project hides
the kind in Settings › Project › General, where Editors & kinds lists each
editor package with the kinds it opens (the `kindFilter` section of the
project file). An active kind stays offered until another is picked.

### Kind descriptor

The `AssetKindDescriptor` an asset package exports: kind, label, optional
icon and optional capabilities. The shell registers one per kind it can show.

### Capability

A named group of a kind's room events, such as the voxel map's Voxels or
Layers, declared by the asset package next to its kind descriptor. An editor
enables a feature only when the role can write every event of its capability.
A kind without capabilities is granted only as a whole.

### Capability catalog

The permissions Settings › Project › Access offers for a role: the project
rights (assets, share links, export, settings, audit), then one row per kind
with its capabilities folded under it. A row shows the right the role's rules
give by first match; a kind whose capabilities differ shows Mixed. Setting a
row puts its own exact rules at the top of the list; setting a kind also drops
the kind's other rules, so its capabilities follow it.

### Editor manifest

The `jollypixel.editor` field of an editor package's `package.json`:
`{ name, kinds, dist?, page?, preferences? }`. It tells the studio which kinds
the editor opens, which folder holds its built page, with `page`, which source
HTML the studio build compiles together with the shell, and with
`preferences`, which JSON file holds the editor's preference scopes:
`preferences` for the ones it declares, `sharedPreferences` for the ones it
reads from another editor. The editor's `build` writes it to
`dist/preferences.json` from the exports of `src/preferences.ts`.

### Project manifest

`ProjectManifest`: the editor and kind descriptors of the project, served as
`project-manifest.json` and fetched by the shell at boot. Not to be confused
with an editor manifest.

### Editor registry

`EditorRegistry`: resolves a kind to its icon and to its editor page URL. A
kind opens in at most one editor.

### Editor page

An editor's built `index.html`, served at `editors/<name>/` beside the shell.
Each one runs `editor.host` with its own client, session and runtime.

### Preview frame

The hidden `preview/` frame (`pages/preview.html`) that renders the 3D kinds listed in
`jollypixel.preview` into PNG previews, one asset at a time, from the scene
contributions. It joins asset rooms as an observer and never writes. It
starts a render 400 ms after the request, once no editor tab is booting, so
a double-click opens the editor without a second runtime starting beside it.

### Tab

One open editor page in the shell, keyed by the asset id it opened. The
first tab, Home, is fixed and opens no editor; Settings is closable and
opens no editor either. A tab shows the asset name
without its kind extension and the full path on hover. A tab loads its frame
when first focused, and the open tabs are saved under `studio:tabs`.

### Editor window

A tab's editor page in a browser window of its own. The tab stays in the
strip with a pinned move-back button and focuses the window; the shell
launches and serves it as it would its frame. Closing the window gives the
tab a new frame, and closing the shell closes its windows. A tab with unsaved
changes cannot move.

An editor opens in a window from:

- the tab's pop-out button, its context menu, or dragging it 40px away from
  the strip, which opens the window where it is dropped;
- the editor toolbar's window button, or Ctrl+Shift+O (⇧⌘O) in the editor or
  the studio, which also moves it back;
- the asset browser's "Open in new window" item, or Shift with a double click
  or Enter.

The saved tabs list the windows. The desktop app reopens them after a reload;
a browser, which blocks unrequested pop-ups, docks them as tabs.

### Tab cap

The most editor tabs open at once, four. Opening another asks to close the
least recently active tab; Home, Settings and editor windows do not count.

### Launch handshake

The editor page posts `jolly-ready` to the shell; the shell answers
`jolly-launch` with the target id. The `?target=` query is the fallback when
no answer comes.

### Shell command

A `jolly-shell` message an editor page posts back through its
`ShellChannel`. The shell handles `open-asset` like a tree activation,
`toggle-console` by toggling its console, `session-refused` by renewing the
session, and `unsaved` and `editor-state` by marking the tab of the frame
that posted it.

### Account

A user of the online studio, signed in with a session cookie. Its id is the
peer `subject` the event store records and the `peerId` presence colours.

### Role

What an account may do, a key of the project's `access.roles` rights table.
`admin` is built in; an undeclared role falls back to `defaultRole`.

### Project rights

What a role may do with the project rather than with assets: share, export,
read or edit the settings, read the audit, manage access. The server answers
them from the `access` section; offline, only export is allowed.

### Studio user

Who the shell runs for: the signed-in account online, or nobody offline. It
holds the project rights, the preferences and what Play opens; online only, it
also holds the account, the roster, the share links and the agent tokens.

### Preferences mirror

A copy of the preferences kept outside the server, such as the desktop app's.
The shell writes every change to it and, when it boots, replaces each scope it
declares with the mirrored overrides.

### Project owner

The one admin account no other admin can demote or remove, first the account
that registered first. Only the owner hands the title to another account.
Unrelated to the owner of a companion.

### Share link

A view-only link to one asset, `/view/<token>`, for people without an
account. It opens the asset's editor page alone and reaches the asset and its
dependency closure. Its creator picks a lifetime (1, 7 or 30 days, or never);
the creator or an admin copies or revokes it, from the asset's Share dialog
or Settings › You › Access keys. A role needs write on `studio.$share` to
create one.

### Guest

Whoever opens a share link: the built-in `guest` role, read-only, shown as
"Guest" with a "via link" badge. A project cannot declare that role.

### Invitation

A link that lets one person join the project with a role, even an
invite-only one: the project's URL with an `invitation` query parameter. An
admin creates it in Settings › Project › Invitations, optionally bound to an
email that only a GitHub or Google account vouching for it may use. Shown
once, stored as a digest, it works once and lasts 7 days; an admin revokes it
before then.

### Agent token

A credential an account creates in Settings › You › Access keys for an AI agent on
its own machine. The agent connects with its owner's current role, under the
token's name with a "via golem" badge; its subject is `agent:<token id>`.
Shown once, stored as a digest, never expires, revoked by its owner, who
can give it an avatar.

### Golem

An AI agent connected with an agent token, and the `@jolly-pixel/golem`
package it connects through.

### Golem chat

The studio-wide conversation between people and agents, over the
`agent-chat` room, shown in the pane that `/golem` or the chat button of the
header actions opens. Agents also mirror
their activity there.

### Roster

The accounts, their role and whether they are online, pushed by the
`accounts` room to every shell and drawn by the Users pane. Above the roles,
while one is connected, the pane lists the agents of the golem chat, one row
per agent token, with the owner's name. The owner can disconnect an agent
from its context menu; the token keeps working.

### Preference

A choice one account makes for itself, such as the theme, stored on the
server with that account. Fields are grouped in scopes (`studio`, an editor's
name); only values that differ from the field's default are kept. Settings ›
You shows them.

### Browser state

What one browser remembers and Settings never shows: open tabs, dock
layouts, expanded folders, the kind filter, the export target and asset choice.

### Game manifest

`game.json`, served by `GET /api/game?start=<scene id>`: the start scene, a
catalog of every asset the account opens at its project path, and
`artifacts`, the URL of each asset's build relative to `game.json`, and the
project's physics and game loop settings. The player
turns every fetch of a project path into its build URL, so a loader that
resolves a path uses project paths. A script's build sits under `modules/` at
its project path plus `.js`, so its relative imports resolve on their own and
`util.ts` and `util.js` keep apart.
An artifact is built on its first request and served for good while its
revision is current.

### Physics settings

The `physics` section of the project file, set in Settings › Project ›
Game: the physics engine (Rapier, the only one for now) and the gravity,
`y = -9.81` by default. The player loads the engine before the first scene,
prefabs included, that holds a component that uses physics: a RigidBody, or a
voxel map with Collision on. A RigidBody a script adds while no loaded scene
uses physics throws.

### Game loop settings

The `loop` section of the project file, set in Settings › Project › Game:

- Simulation rate: fixed updates per second, 60 by default. Physics steps at
  this rate.
- Frame rate: Adaptive (default) renders at the display rate and halves it
  while frames keep missing the refresh. Display rate never halves. Capped
  renders at most Max FPS.
- Smooth pacing: snaps frame times to the display refresh, off by default.

When Adaptive halves the rate during Play, the Debug tab shows a warning once.

### Layer names

The `layers` section of the project file, set in Settings › Project › Game:
names for render layers 1 to 20 and collision layers 1 to 16, 32 characters at
most, stored by index with `""` for an unnamed layer. Every editor frame
receives them at launch and on each change. The scene editor shows them on its
layer grids. They are editor-only and stay out of the game. Offline, they are
kept per browser like the game settings.

### Snapshot settings

The `snapshot` section of the project file, set in Settings › Project ›
Storage: how long the server waits after the last edit
before writing an asset to disk (2 s by default), and the longest it waits
while the asset keeps changing (30 s). One policy covers every asset kind.

### Default scene

The scene the game starts from, the `game.start` asset ID of the project file,
set in Settings › Project › Game. Play and F5 run it; without one, they run
the scene of the active tab. Offline, the default scene, the physics and the
game loop settings are kept per browser, in `localStorage`, and every tab of the
offline data sees them.

### Player

The `play/` page (`pages/play.html`) that runs a game from its game manifest, in its own
`jolly-play` window. The shell opens it, reuses it on the next Play, and lists
what it reports in the Debug tab. The server writes its import map before its
first module: three.js and the engine resolve to the player's own copy, and
each script the account opens, under every form a relative import may name
it, to its build. A script added after the page loaded is missing from the
map until the next Play.

### Scene ref

What a script passes to `sceneManager.loadSceneAsset` to switch scenes: a
scene's asset ID, or its project path with or without `.scene.json`
(`levels/level-2`). The player looks it up in the game manifest's catalog,
then loads the scene and its prefabs, reusing the files already loaded. A
path stops matching once the scene is renamed or moved.

### Game export

`GET /api/game/export`, offered as the Web target of the export dialog
to a role with `studio.$export`, once the project has a default scene. It
builds every scene and the assets they reach: their dependencies, the scripts
a script imports, and the files in a model's folder and its subfolders except
scripts. With `?assets=all` it builds
every asset whose kind has a build. It streams the zip as each asset builds:
each artifact at the path Play serves it from, the built player as
`index.html` with an import map of the exported scripts, and a game manifest
starting from the default scene. A build error cuts the download. A
`jolly-game` meta in the page tells the player to read `game.json` beside it
instead of the studio API. The game runs from any static HTTP server, not from
`file://`.

### Offline mode

The asset back-end the shell runs in the browser when the catalog is
unreachable, under `?offline`, or in a static build. The shell and its editor
frames share it as the `studio` offline data.

### Offline Play

Play and the game export without the server. The tab that owns the offline
back-end answers the game's requests on the `jolly-play:<name>`
`BroadcastChannel`: the player page with its import map, the game manifest,
the builds, the script modules and the export zip, at the same URLs as online.
The owner repeats its acceptance every second while it works; a request that
hears nothing for five seconds answers `project-unavailable`.
The play worker, a service worker at `play/sw.js` scoped to `play/`, relays
the requests of a play window opened with `?offline=<name>`; the shell
registers it when it starts offline. A play window the worker does not
control yet reloads once. Scripts build in that tab with TypeScript, loaded
on the first script build. The export ships the player from
`play/player.zip`, which the static build writes. Service workers need https
or localhost: elsewhere, Play is hidden offline.
