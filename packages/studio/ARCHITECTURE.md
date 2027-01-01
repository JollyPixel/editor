# Architecture

`@jolly-pixel/studio` opens one project: one asset back-end, one asset tree,
one editor page per tab. Terms are defined in the [glossary](./GLOSSARY.md).

## One project, one back-end

```mermaid
flowchart TB
    File[".jollypixel/project.json"] --> Project["Project"]
    Project --> Kinds["kind packages"]
    Project --> Editors["editor packages"]
    Kinds --> Backend["ServerBackend<br/>asset server, accounts, /api/"]
    Editors --> Manifest["project manifest + editor pages"]
```

- The project file lists the editors and kinds. Only the server writes it.
- `vite/backend` mounts the back-end in dev, `JollyServer` when hosted. The static build has none and starts offline.
- `vite/bootPreloads.ts` makes the shell page request the manifest and `/me` before its script runs, and the offline back-end's chunks when the page opens with `?offline` (always in the static build). Until `Studio.attach`, the Home cards keep their size and show no controls.
- The back-end lives in `@jolly-pixel/server`. The studio passes it the shell, the project template, the seed and the package folders from a `StudioFiles` (`node/StudioFiles.ts`), built from the studio root.
- Code: `node/`, `vite/`.

## Data in the shell, code in the frames

```mermaid
flowchart TB
    Backend["back-end"] -->|"catalog + manifest"| Shell["shell<br/>asset tree + tabs"]
    Shell <-->|"postMessage"| Frame["editor frame<br/>one per tab"]
    Frame <-->|"asset rooms"| Backend
```

- The shell never loads kind handler or editor code, and shares no objects with the frames.
- `@jolly-pixel/server` exports the API contract from its root. `shared/` holds the seed, the shell's preference scopes and the editor page rebuild event: the only studio code that runs in both the browser and Node.js. `node/` and `vite/` never import `src/`.
- The Docs tab reads `virtual:jolly-pixel/docs` (`vite/docs/scriptDocs.ts`): the page titles at boot, each page's Markdown as its own chunk when opened. Each `@jolly-pixel` package in `SCRIPT_IMPORTS` of `@jolly-pixel/scripting` gets a book, in that order, labelled after its folder. Each `docs/` subfolder is a section, `guides` first, led by the page named after the folder; `docs/internals/` is left out.
- The shell pages (Settings, Docs, Debug) are listed once in `src/shell/studioPages.ts`: `Studio` renders a lazily loaded slot for each, and `EditorTabs` opens them behind closable tabs.
- Code: `src/shell/`, `shared/`.

## Opening an asset

```mermaid
flowchart TB
    Browser["asset-browser"] -->|"asset-open"| Session["StudioSession"]
    Session --> Tabs["EditorTabs"]
    Tabs --> Frames["EditorFrames"]
    Frames -->|"jolly-ready, jolly-launch"| Frame["editor frame"]
    Frame -->|"jolly-shell commands"| Session
```

- The iframe is created on first focus, then only hidden: moving it would reload it.
- An editor window replaces the tab's iframe with a popup and a placeholder
  in the frames container. The shell polls `closed` to give the tab its
  iframe back. Its `window.open` name starts with the editor host's
  `EDITOR_WINDOW_NAME_PREFIX`, which tells the page to take its launch from
  its opener and the desktop app to remember the window's bounds per name.
- Opening an asset straight in a window calls `window.open` before any
  `await`, so the click or key press still allows the pop-up, and adds its
  tab only once the window opened.
- The launch carries ports for the shell catalog and the frame's console.
- The shell handles an editor page's `ShellCommand`s: `open-asset` like a tree activation, `toggle-console` by toggling its console, `session-refused` by renewing the session, and `unsaved` and `editor-state` by marking the tab of the frame that posted it.
- Code: `src/tabs/`, `src/shell/`.

## Who may do what

```mermaid
flowchart TB
    Cookie["session cookie"] --> Accounts["Accounts<br/>role per account"]
    AccessFile["access section"] --> Access["ProjectAccess<br/>rights table"]
    Accounts --> Access
    Share["share link guest"] --> Rooms["asset rooms"]
    Access --> Rooms
    Access --> Api["/api/ routes<br/>ProjectRights"]
```

- Assets reach the browser through the rooms only. Vite never serves the asset files.
- Offline there are no accounts, and exporting the game is the only project right.
- Code: `src/accounts/`, and `@jolly-pixel/server` for the server side. See [people](./docs/people.md).

## Preferences follow the account

```mermaid
flowchart TB
    Store["accounts.db<br/>or localStorage offline"] --> Prefs["shell Preferences"]
    Prefs -->|"jolly-preferences"| Frames["frames that read the scope"]
    Frames -->|"update-preferences"| Prefs
```

- The scopes come from the shell, the host and each editor package. The server drops unknown scopes and fields.
- Only values that differ from a field's default are stored. A `PreferencesMirror` receives every change, and at boot the shell replaces each scope it declares with the mirrored overrides.
- Code: `src/preferences/`, and `@jolly-pixel/server` for the scopes and their storage.

## Offline Play

```mermaid
flowchart TB
    Game["play window<br/>?offline=studio"] -->|"fetch"| Worker["play worker<br/>play/sw.js"]
    Worker -->|"jolly-play:studio channel"| Owner["tab owning the<br/>offline back-end"]
    Export["Export, any tab"] -->|"jolly-play:studio channel"| Owner
    Owner --> Domain["PlayableGame, GameArchive<br/>from @jolly-pixel/game"]
```

- The owner answers the routes the server answers online, so the player has one code path. It reads them with `parseGameRequest` and maps their errors with `GAME_FAILURES`, all from `@jolly-pixel/game`. `OfflinePlayHost` runs from the `serve` hook of the offline back-end, only in the tab that holds its lock.
- Code: `src/connection/offline.ts`. The host, the worker and its Vite plugin come from `@jolly-pixel/game`.

## Play reports

```mermaid
flowchart LR
    Game["play window<br/>console, logger, errors"] -->|"PlayReporter, every 100 ms"| Studio["StudioPlay"]
    Studio --> Log["PlayLog"] --> Tab["Debug tab"]
    Game -->|"PlayStatsStream, every stats flush"| Stats["PlayStats"] --> Tab
```

- The play window maps stack frames to project scripts itself: only there do module URLs resolve, online and offline. It reads each script's inline source map, loading `@jridgewell/trace-mapping` on first use.
- The engine logger writes to the console methods `captureConsole` hands back, so a logger entry is reported once.
- A flood past 500 reports per batch is cut and reported as one warning.
- "Play with profiler" adds `?profile` to the play URL. The play window then posts each stats flush with its frames, and the metric definitions when they change. `PlayStats` mirrors them as a `StatsFeed`, so the Debug tab's board and `CaptureRecorder` read it like a local runtime. While the studio records, it tells the play window, whose own recorder then records too; each flush carries the spans it kept (render passes, long frames, measures). Frame and span starts move onto the studio's clock through each window's `timeOrigin`. Exported games leave the stream's chunk out.
- Code: `src/play/`, `src/shell/debug/`. The play window's side is the player in `@jolly-pixel/game`.

## Golem requests

```mermaid
flowchart LR
    Golem["golem"] -->|"studio-requests room"| Server["server"]
    Server -->|"owner's studio holding the target"| Requests["StudioRequests"]
    Requests -->|"jolly-profile-capture"| Frame["editor frame"]
    Requests --> Play["StudioPlay.capture"]
    Requests --> Snapshots["AssetSnapshots"]
    Snapshots -->|"jolly-snapshot"| Frame
    Snapshots -->|"framed views"| Preview["preview page"]
```

- The studio publishes its open tabs, and whether Play streams with the profiler, on every change. The server routes a golem's request only to a studio of the golem's owner.
- A snapshot's `"editor"` view comes from the asset's editor frame. Its framed views (`"iso"`, `"front"`...) come from the hidden preview page, which loads the asset once for all of them. `SnapshotSheet` lays several views out as one labelled grid.
- A Play capture records on the studio's own recorder, so the Debug tab shows it recording.
- One time budget, `studioCaptureTimeoutMs(frames)`, bounds a capture: the editor or Play stops at it, and the server waits a little longer.
- An editor answers on a `MessagePort` sent with `jolly-profile-capture`. Its frame's launch ports own it, so reloading or closing the editor fails the request.
- Code: `src/golem/StudioRequests.ts`, `src/golem/AssetSnapshots.ts`, `src/tabs/EditorFrame.ts`, `src/play/StudioPlay.ts`, `src/preview/`.

## Editor pages

```mermaid
flowchart TB
    Package["editor package<br/>jollypixel.editor manifest"] --> Dev["dev: compiled from source<br/>by the studio's Vite server"]
    Package --> Build["build:hosted, build:static<br/>compiled with the shell"]
    Build --> Chunks["one ui, lit and three across pages"]
```

- Both paths resolve the scene's `virtual:jolly-pixel/contributions/scene` against the studio's project, read from the project template in builds and with `JOLLY_PROJECTS`. One Vite module graph holds one set of contributions, so a hosted project listing a package outside it does not open (`ShellPackages`).
- A page without source HTML is served from its built folder; in dev, a rebuild of that folder reloads the editor's tabs.
- An editor manifest is `{ name, kinds, dist?, page?, preferences? }`: `dist` is the folder of the built page, `page` the source HTML the studio build compiles with the shell, and `preferences` the JSON file of the scopes it declares (`preferences`) and reads from another editor (`sharedPreferences`). The editor's `build` writes that file to `dist/preferences.json` from the exports of `src/preferences.ts`.
- The studio's other pages live in `pages/`: `pages/<route>.html` is served and built at `<route>/index.html`, like a compiled editor page. The preview frame page, `pages/preview.html` (`src/preview/`), reads the same scene contributions to render 3D asset previews. It starts a render 400 ms after the request, once no editor tab is booting, so a double-click opens the editor without a second runtime starting beside it.
- `test/vite/studio.bundle.spec.ts` guards the shared chunks.
- `vite/compileHints.ts` starts each chunk mostly made of `kCompileHintModules` (the UI kit, three's WebGPU renderer and TSL, the editor packages) with `//# allFunctionsCalledOnLoad`, so V8 compiles it on a background thread as it loads instead of function by function on the main thread. V8 ignores the comment below the first line, and Vite adds its preload map after every `generateBundle` hook, so the plugin rewrites the written files before `precompress` reads them. The hint is part of the file hash. Pick the modules with `perf/open/coverage.ts`.
- Code: `vite/pages/editorPages.ts`, and `@jolly-pixel/server` for the editor packages.
