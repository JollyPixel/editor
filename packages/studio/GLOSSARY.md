# Studio glossary

The studio opens one project: a page, the **shell**, lists its assets and
opens each one in its editor page, one per tab. Launch, session, target and
offline mode are defined by `@jolly-pixel/editor.host`; asset kind handler,
asset build and snapshot by `@jolly-pixel/asset-server`; role and right by
`@jolly-pixel/network`; golem, agent token and golem chat by
`@jolly-pixel/golem`.

Each term below describes the idea first. The *In code* line names where it
shows up. What the pages and settings do is in [the shell](./docs/shell.md),
[the project file](./docs/project.md) and [people](./docs/people.md).

## Project

### Project

An asset root on disk with its configuration file,
`.jollypixel/project.json`, which lists the editor and kind packages it uses.
One studio process opens one project, or a folder of them, each under
`/p/<slug>/`. A project root that lacks them receives the **seed** assets,
which never overwrite an existing path.

*In code:* `StudioFiles.openProject`, `HostedProject`, `createStudioSeed`.

### Archived project

A project the server owner took out of the projects list, with its whole
folder kept. A deleted one is an archived project that goes for good after 30
days. Not to be confused with a **project archive**, the exported zip.

*In code:* `ArchivedProjects` and `HostedArchives` in `@jolly-pixel/server`.

### Editor manifest

The `jollypixel.editor` field of an editor package's `package.json`: the kinds
the editor opens, and where its page and preference scopes are. A kind opens
in at most one editor, served as its **editor page** at `editors/<name>/`.

*In code:* `EditorRegistry` resolves a kind to its icon and page URL.

### Project manifest

What the shell fetches at boot: the editor and kind descriptors of the
project. Not to be confused with an editor manifest.

*In code:* `ProjectManifest`, served as `project-manifest.json`.

### Default scene

The scene the game starts from, set in Settings › Project › Game. Play runs
it; without one, Play runs the scene of the active tab, and the Web export is
unavailable.

*In code:* `game.start` in the project file.

## Shell

### Shell

The studio page around the editors: the header, the tab strip and Home. It
holds data only, the catalog and the project manifest, and never loads kind
handler or editor code. Editor pages talk to it by message, never by shared
objects.

*In code:* `src/shell/`. An editor page posts a `ShellCommand` back through
its `ShellChannel`.

### Tab

One open editor page, keyed by the asset id it opened. Home is the fixed
first tab; Settings, Docs and Debug are shell pages and open no editor. A tab
loads its editor page when first focused, then only hides it. A tab moved to
a browser window of its own is an **editor window**: it stays in the strip
and gets its frame back when the window closes. At most four editor tabs are
open at once, the **tab cap**.

*In code:* `EditorTabs`, `EditorFrames`, `EditorWindow`, `DEFAULT_TAB_CAP`.
The editor page posts `jolly-ready`, the shell answers `jolly-launch`.

### Companion

An asset nested under another in the tree, its **owner**: same folder, same
name before the first dot, and referenced by the owner
(`overworld.blockset.json` under `overworld.voxelmap.json`). Renaming or
moving the owner takes its companions along; duplicating it asks whether to
copy or share them. The pairing is derived from paths
and dependency edges, never stored, and an asset several owners reference is
nested under none.

*In code:* `AssetCompanions`, and the kind handler's `companions`.

### Occupant

A person or agent with an asset open, drawn as a dot of their color on the
asset's row: full when it is their focused tab, faded otherwise. The viewer's
own window is not counted.

*In code:* `AssetOccupancy`, from the `openAssets` presence on the catalog
room.

### Preview frame

The hidden page that renders 3D assets into PNG previews, one at a time. It
joins asset rooms as an observer and never writes.

*In code:* `PreviewFrame`, `pages/preview.html`, the kinds listed in
`jollypixel.preview`.

## People

### Studio user

Who the shell runs for: the signed-in account or a **guest** online, or nobody
offline. It
holds the **project rights**, what a role may do with the project rather than
its assets (share, export, settings, audit, access), and the account's
preferences. Offline, only export is allowed.

*In code:* `StudioUser`, `ProjectRights`.

### Guest

Someone in the project without an account, under a random name, view-only. Only a
project whose settings turn guests on takes them. Guests and share-link visitors
are the **visitors** the people button can hide.

*In code:* `StudioGuest`, `access.guests` in the project file, `PeopleFilter`.

### Server owner

The one admin account no other admin can demote or remove, first the account
that registered first. It owns every project of the server and alone hands
the title to another account. Unrelated to the owner of a companion.

*In code:* `requireServerOwner` in `@jolly-pixel/server`.

### Share link

A view-only link to one asset, `/view/<token>`, for people without an
account. It opens the asset's editor page alone and reaches the asset and its
dependencies. Whoever opens it is a **guest**, a built-in read-only role no
project can declare.

*In code:* `ShareLinksClient`, the `studio.$share` right to create one.

### Preference

A choice one account makes for itself, such as the theme, stored on the
server with the account and shown in Settings › You. Fields are grouped in
scopes, `studio` and one per editor. **Browser state** is what one browser
remembers and Settings never shows: open tabs, dock layouts, expanded folders,
the kind filter.

*In code:* `src/preferences/`, `BrowserState`. A `PreferencesMirror`, such as
the desktop app's, keeps a copy outside the server.

## Play

### Player

The `play/` page that runs a game in its own window. The shell opens it,
reuses it on the next Play, and lists what it reports in the Debug tab. It
loads every asset from its **build**, found through the game manifest.

*In code:* `StudioPlay`. The page, `GameManifest` and `PlayableGame` in
`@jolly-pixel/game`.

### Game export

The game as a zip that runs from any static HTTP server: the player, the
builds of the scenes and the assets they reach, and a game manifest. It is the
Web target of the export dialog; the Project target is the **project
archive**, the asset sources.

*In code:* `GET /api/game/export`, `GET /api/project/archive`.

### Offline Play

Play and the game export with the asset back-end running in the browser. The
tab that owns the offline back-end answers the game's requests at the same
URLs as the server, relayed by the play worker. It needs https or localhost.

*In code:* `OfflinePlayHost`, `OfflinePlayClient`, `play/sw.js`.
