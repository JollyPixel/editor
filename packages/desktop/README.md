Electron app that runs a local studio server and opens studio windows

## 📌 About

The app starts a studio server on `127.0.0.1` in an Electron utility process
and opens its pages in sandboxed windows. Every studio window loads the shell
from the server it talks to, so the app bundles no studio code of its own
besides the server entry.

- `src/ipc/`: what the processes say to each other. `pages.ts` is the one
  contract between main and the pages: the calls of each group
  (`DesktopCalls`, `StudioCalls`, `AnyPageCalls`), the events main sends
  (`DesktopEvents`), and the tables (`DESKTOP_CALLS`, `STUDIO_CALLS`,
  `ANY_PAGE_CALLS`) that name every call with the kind of each argument. A call is the `<group>:<name>` channel.
  `server.ts` types the calls and reports between main and the server
  process.
- `src/main/`: `main.ts` wires everything together. `AppPages` serves a
  group of calls to the pages allowed to make them, checks each argument
  against its kind, and broadcasts events to the app pages. `AppLifecycle`
  hides the Server window on close, quits once no window shows and stops the
  server first.
  - `local/`: `LocalServer` supervises the server process, sends it calls,
    and signs the app in as its owner. `ProjectsDesk` answers the project
    calls: it asks for a folder, creates or adds the project there, and opens
    projects in the local session. `LogBuffer` keeps the output the Logs tab
    shows.
  - `remotes/`: `RemoteServers`, the saved remote servers, and
    `ServerAddress`, the URL rules they follow. `RemotesDesk` opens a remote
    in the session of its origin and clears that session once no saved
    remote uses the origin.
  - `sessions/`: the local session and one session per remote origin, the
    owner cookie set on the local one, and the clearing of a remote one.
  - `windows/`: the Connections and Server windows (`AppWindow`), studio
    windows (`StudioWindow`, one per session and projects page or project
    through `StudioWindows`), the bounds editor windows reopen with, the
    title bar options (`titleBar.ts`), the menu the pages' title bars open
    (`FrameMenu`) and the application menu. `StudioWindow` talks to Electron through `StudioDesktop`: every
    window a studio page opens keeps the studio's session and preload, and
    navigation leaves the studio's origin only for the system browser.
  - `PreferencesStore`: the machine copy of the account preferences.
- `src/server/`: the utility process entry. It opens a `JollyServer` on the
  project list kept in the app's user data folder, `PortFile` listens on the
  port of the previous run, and `LocalStudio` answers the calls of main:
  the projects of the Server window and the creation of the owner.
- `src/common/`: `JsonFile`, which reads the JSON files main and the server
  process keep under `userData` and replaces them atomically.
- `src/preload/`: `app.ts` builds the Connections and Server windows'
  `window.jollyDesktop` from `DESKTOP_CALLS`, with an `on(event, listener)`
  per group, and never exposes `ipcRenderer` itself. `studio.ts` gives every
  studio window the preferences mirror the shell writes each change to. Both
  expose the frame menu calls, `ANY_PAGE_CALLS`, which every page may make.
- `src/renderer/`: the Connections window (the local server and the saved
  remotes) and the Server window (Projects and Logs).

The app keeps its state under Electron's `userData` folder:
`server/accounts.db`, `server/projects.json`, `servers.json` (the saved
remotes), `preferences.json` (the overrides of every preference scope a
studio window wrote, restored on each server the app signs in to),
`local-server.json` (the port reused on the next start so the studio's
per-origin storage survives a restart) and `editor-window.json`, the
bounds the next editor window opens with. The studio's New project goes
to `Documents/JollyPixel`; the Server window creates wherever the user picks.

The local server opens its accounts with a random master password minted on
each start, so no one registers the first account over HTTP. Until the server
has an owner, the Connections window asks for a username and a password and
the server process creates the owner. On each start the process opens a
session for the owner, and main sets its cookie on the local session before
any local window loads. A page in the user's browser reaches the loopback port
too, so only the app's windows get that cookie; a browser signs in with the
owner's password.

A studio tab moved to its own window opens as another window of that studio,
with the same session and preload. It opens where the last editor window
closed, if a screen still shows that spot, and closes with its studio window.
A page that holds unsaved changes asks before its window closes or reloads.

The Connections, Server, studio and editor windows hide the system title bar.
The system draws only its window buttons, over the page. On a studio or
editor page they take the color of its `theme-color`, which the page keeps on
its title bar's background; the app's own pages set none and keep the dark
default. The page draws the rest: the studio's header, or the
`<jolly-title-bar>` on the projects page, editor pages and the app's own
pages. Their menu button lists Connections, Local server, Reload, Developer
tools and Quit. Any page the preload runs in may run them, a remote server's
studio pages included. Other popups, such as Play, keep the system frame. The
application menu still holds the keyboard shortcuts, and the macOS menu bar.

A remote server's URL must use `https`, unless it is on loopback. Each remote
origin gets its own persistent session, cleared when the remote is removed.
The local server keeps one session whatever its port.

## 💃 Getting Started

This workspace-private package is never published.

```bash
$ pnpm --filter @jolly-pixel/studio run build:deps
$ pnpm --filter @jolly-pixel/studio run build:hosted
$ pnpm --filter @jolly-pixel/desktop run dev
```

`dev` builds the app and starts Electron on the workspace folders: the server
serves `packages/studio/dist` and resolves kinds and editors from
`packages/assets` and `packages/editors`.

```bash
$ pnpm --filter @jolly-pixel/desktop run package
$ pnpm --filter @jolly-pixel/desktop run make
```

`package` rebuilds the studio and the app, deploys the server's production
dependencies to `out/resources/server` with `pnpm deploy`, then writes the app
to `out/JollyPixel-<platform>-<arch>/`. `make` builds the installers instead.

```bash
$ pnpm --filter @jolly-pixel/desktop run icons
```

The app icon comes from `assets/icon.svg`, and from `assets/icon-small.svg`
at 32 pixels and below, where the full logo blurs. `icons` renders them to
`icon.png` (Linux windows, macOS dock in `dev`), `icon.ico` (Windows
executable, installer and windows) and `icon.icns` (macOS app). `dev`,
`package` and `make` run it first, so the generated files stay out of Git.

## ✨ Contributors guide

```bash
$ pnpm run test
$ pnpm run lint
$ pnpm run test:e2e
```

`test:e2e` drives the packaged app, so run `package` first.

## 📃 License

MIT
