# Desktop app

An Electron app that starts a local server, connects to local or remote
servers, keeps preferences on the machine and lets an editor tab live in its
own window. The studio stays the UI for projects: every studio window loads
the shell from the server it talks to. The app adds only the windows the
studio has no equivalent for, built with `@jolly-pixel/ui`.

## Decisions

### Studio windows load the shell from their server

The shell reaches accounts, the API and the socket relative to
`document.baseURI` (`connectStudio`), so a window on `http://host/p/<slug>/`
is a complete studio. The app never bundles the shell: each server serves the
shell that matches it, which rules out version skew, CORS and cross-origin
cookies. The studio does not know it runs in Electron, apart from the
preferences `mirror` and the editor windows below, which also work without
it.

### The local server runs in a utilityProcess

`utilityProcess.fork()` runs the server on Electron's bundled Node, in its own
process. `node:sqlite` is synchronous and asset rooms do CPU work, so the main
process would stall every window; a crash would also take the app down.

- Pin an Electron major whose bundled Node is 24 or newer, matching the root
  `engines` and `node:sqlite` without a flag.
- The desktop owns the server entry, its equivalent of `studio/node/start.ts`.
  It calls `JollyServer.open` with typed options and reads no environment
  variable.
- It listens on `127.0.0.1`, port 0, and reports the URL to main over a
  `MessagePort`, along with errors and project list changes. Main streams its
  stdout and stderr into the Logs tab.
- Quitting the app disposes the server (`Symbol.asyncDispose`), which closes
  the databases.

### The studio's server files come from a root

`node/studioFiles.ts` finds the shell, the package folders and the seed from
its own location (`STUDIO_ROOT = import.meta.dirname/..`), and Node refuses
to strip types from `.ts` files under `node_modules`. Neither works from an
installed app.

- `StudioFiles` (`node/StudioFiles.ts`) takes the studio root instead and
  holds the shell folder, the package search folders, the template, the seed
  and the preference scopes. `node/workspace.ts` builds the workspace one for
  `start.ts`, `vite.config.ts`, perf and tests. The studio exports it as
  `./node`.
- The desktop bundles its main, preload and server entries with Vite, which
  inlines the studio wiring.
- The app ships the studio's `dist/` and `public/` with the built editor and
  kind packages as resources. Kinds load their handlers from package folders
  at runtime, so the resources come from `pnpm deploy --prod` and keep a real
  `node_modules` tree. The server entry passes `process.resourcesPath` when
  packaged and the workspace folders in dev.

### Projects live where the user keeps them

A third `ProjectRegistry` in `@jolly-pixel/server`, `ProjectList`, next to
`ProjectFolder` and `SingleProject`. A headless `JollyServer` can use it as
well; the desktop only passes `ProjectHosting.list(state, folder)`.

- It keeps absolute project folders in a JSON file in the server's state
  folder. The slug is the folder name, deduplicated on collision, mounted with
  `PrefixMount`.
- Add registers an existing folder holding `.jollypixel/project.json`. Create
  makes a project in the default `folder`, as the studio's New project and
  Import do. Creating in a folder the user picks waits for step 5 and goes
  through `HostedProjects`, which seeds the project. A listed folder that lost
  its project file is hidden until it comes back.
- Remove forgets the folder and never deletes a file. Rename changes the slug,
  not the folder.
- The server state (`accounts.db` and the list) lives under
  `app.getPath("userData")`.

### Signing in to the local server

The normal flow: the first time a local project opens, `SignInDialog` asks
the user to register, and the first account becomes the server owner. The
cookie lives in a persistent session partition, so this happens once per
install. The server listens on loopback only and has no master password.
Silent owner provisioning (a session opened without credentials) waits until
the first-run dialog proves annoying.

### Windows

- **Connections**, the start window: the local server with start, stop and
  its status, then the saved remote servers (label and URL; add, edit,
  remove). Open loads the server's root, the studio's projects page, in a
  studio window. Closing it does not quit while other windows are open.
- **Server**, one for the local server. Logs shows the server's output, kept
  in a ring buffer in main so it survives closing the window. Projects manages
  the `ProjectList`: add a folder through the native dialog, create, forget
  and open. Closing the window hides it; the server runs until stopped or the
  app quits.
- **Studio**, one `BrowserWindow` per opened server page. Opening a project
  that already has a window focuses it.

### Preferences follow the machine

The desktop keeps one preferences file in `userData`: the overrides of every
scope it has seen, including scopes only some servers know.

- `AccountPreferences` takes an optional `mirror`, an interface with
  `read()` and `write(scope, overrides)`. The studio preload exposes it to
  studio windows through `contextBridge`; a browser has none and nothing
  changes.
- On load, every local scope that differs from the server's is written to the
  server through the usual write path: the local copy wins on connect. Every
  change in a studio window then updates the local copy. Windows of the same
  server keep using the `BroadcastChannel`; windows of another server pick
  the change up on their next load.
- Last writer wins per scope. A change made from a plain browser on a remote
  server is overwritten on the next desktop connection, because servers store
  no timestamps to merge with.
- Main checks every `write` against `preferenceOverridesSchema`.

### An editor tab in its own window

One shell keeps serving every window of a project: its catalog share,
presence and tab state stay in one place.

- The editor host addresses `opener ?? parent` in
  `HostMessageLaunchSource`; `ShellChannel` already takes the shell window as
  its port.
- `EditorFrame` takes either an iframe or a `Window` from `window.open`. A
  "Move to new window" tab command opens the editor URL in a popup and
  launches it with the same message and ports. The tab stays in the strip and
  focuses the window.
- Closing the window gives the tab its iframe back, which reloads the editor,
  as moving an iframe already does. Closing the shell closes its editor
  windows.
- The command is offered on the web too, as a popup.
- In the app, `setWindowOpenHandler` turns same-origin popups into
  `BrowserWindow`s with the studio preload and remembered bounds, and sends
  any other URL to the system browser.

### Remote servers and window security

- Saved remotes are `{ label, url }` entries in `userData`. The URL is an
  `http(s)` origin with an optional base path; any host except loopback must
  use `https`, and certificate errors are never overridden.
- Studio windows run with `contextIsolation`, `sandbox` and no
  `nodeIntegration`, one persistent session partition per server origin.
  Navigation out of the window's origin opens in the system browser.
- Every studio window, remote ones included, gets the preferences `mirror`.
  Adding a server trusts it with preferences, which hold no secret.
- Connections and Server load local files only and are the only windows with
  the app preload, which exposes named operations and never `ipcRenderer`.

## Workspace

`@jolly-pixel/desktop` in `packages/desktop`, private.

- `src/main/`: windows, the connections and preferences stores, the server
  supervisor and its log buffer.
- `src/server/`: the utilityProcess entry.
- `src/preload/`: `studio.ts` exposes the `mirror`, `app.ts` the operations
  of the app windows.
- `src/renderer/`: the Connections and Server pages. Lint keeps `node:` and
  `electron` imports out of it.
- Vite builds the renderer pages and the main, preload and server entries.
  Electron Forge only packages and makes the installers. New dependencies:
  `electron` and `@electron-forge/*`.
- Scripts: `dev` builds and starts Electron on the workspace folders, `build`,
  `package`.

## Tests

- Main's logic lives in plain classes that take what they need through small
  interfaces rather than the `electron` module, and gets `node:test` specs:
  the connections store, the preferences store and its sync rule, the log
  buffer, the server supervisor on a fake process, and the window registry.
  The Electron glue in `src/main/` stays thin and untested.
- Specs in the touched workspaces: `ProjectList` on a temp folder (add,
  create, forget, slug collisions, list file), `AccountPreferences` with a
  mirror, `EditorFrame` with a window target under happy-dom, and the host
  launch source with an opener.
- One Playwright smoke test through `_electron.launch`, added with step 4:
  start the app, start the local server, add a fixture project, open it and
  see the asset tree. It is the only test that runs the real utilityProcess,
  the packaged resources and several windows together. It builds on
  `@jolly-pixel/e2e`, which gains a generic Electron launch helper if it
  lacks one.

## Steps

Each step lands working on its own.

1. Studio: `StudioFiles` takes a root and is exported as `./node`; `start.ts`
   and `vite.config.ts` move onto it. Done.
2. Server: `ProjectList` and `ProjectHosting.list(state, folder)`. Done.
3. Desktop skeleton: the workspace, the server entry and the Connections
   window with the local server. Open shows the local projects page. Runs in
   dev on the workspace folders.
4. Packaging: Forge with the `pnpm deploy` resources, proving kinds and
   editors resolve from an installed app, then the smoke test.
5. Server window: Logs and Projects.
6. Remote servers: saved remotes, session partitions, the navigation guard.
7. Preferences: the studio `mirror` and the desktop store.
8. Editor windows: the host's `opener`, the `EditorFrame` window target and
   the tab command, then `setWindowOpenHandler`.

Steps 1, 2, 7 and 8 change other workspaces and their docs. None needs a
changeset: studio, server, editor.host and desktop are all private.

## Out of scope

Auto-update, code signing and notarization, `jollypixel://` deep links, a
tray icon, exposing the local server on the network, and live preference
pushes between servers.
