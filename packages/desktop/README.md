Electron app that runs a local studio server and opens studio windows

## 📌 About

The app starts a studio server on `127.0.0.1` in an Electron utility process
and opens its pages in sandboxed windows. Every studio window loads the shell
from the server it talks to, so the app bundles no studio code of its own
besides the server entry.

- `src/main/`: the windows, `LocalServer` (the server process supervisor),
  `LocalServerCalls` (the calls sent to that process and their
  replies), `LogBuffer` (the server output the Logs tab shows),
  `RemoteServers` (the saved remote servers), `PreferencesStore` (the
  machine copy of the account preferences) and `StudioWindows` (one window
  per projects page or project).
- `src/server/`: the utility process entry. It opens a `JollyServer` on the
  project list kept in the app's user data folder, `PortFile` listens on the
  port of the previous run, `LocalProjects` answers the project calls of
  the Server window, and `LocalOwner` creates the server owner and opens its
  sessions.
- `src/preload/`: `app.ts` exposes named operations to the Connections and
  Server windows, never `ipcRenderer` itself. `api.ts` types every channel
  once (`AppInvokes`, `AppEvents`) for both the preload and main.
  `studio.ts` gives every studio window the preferences mirror the shell
  writes each change to.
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

## ✨ Contributors guide

```bash
$ pnpm run test
$ pnpm run lint
$ pnpm run test:e2e
```

`test:e2e` drives the packaged app, so run `package` first.

## 📃 License

MIT
