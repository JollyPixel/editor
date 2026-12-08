Electron app that runs a local studio server and opens studio windows

## 📌 About

The app starts a studio server on `127.0.0.1` and opens its projects in
studio windows. It also saves remote servers; their URL must use `https`
unless it is on loopback.

On the first start, the app asks for the username and password of the local
server's owner. Its own windows are signed in as the owner; a browser on the
same port signs in with that password.

The app keeps its state in Electron's `userData` folder: the accounts and
project list under `server/`, the saved remotes (`servers.json`), the
preferences, the local server's port and the last editor window's bounds.
New projects go to `Documents/JollyPixel`.

Each start also writes a `jolly-golem` launcher to `userData/golem/`, which
runs the bundled `@jolly-pixel/golem` in the app's own Node.js. The Agents
page prints it in the lines that connect an AI agent, and `script_run` runs
scripts from `userData/golem/scripts/`.

## 💃 Getting Started

This workspace-private package is never published to npm.

```bash
$ pnpm --filter @jolly-pixel/desktop run build:studio
$ pnpm --filter @jolly-pixel/desktop run dev
```

The server serves the studio's `dist/`, so run `build:studio` once, then again
after a change to the studio or to an editor or asset package. `dev` builds
the app and starts Electron. The golem launcher runs golem's `dist/`: run
`build:golem` before connecting an agent.

```bash
$ pnpm --filter @jolly-pixel/desktop run package
$ pnpm --filter @jolly-pixel/desktop run package --make
```

`package` builds the studio and the app, then writes the app to
`out/JollyPixel-<platform>-<arch>/`. `--make` also writes the installers to
`out/make/`: a Squirrel setup on Windows, a zip on macOS and Linux.

## 🚀 Releases

This package is versioned by Changesets like the published ones, but it is
released as installers in [JollyPixel/desktop](https://github.com/JollyPixel/desktop/releases),
with `v<version>` tags. When a push to `main` changes `package.json` to a
version that has a CHANGELOG section and that repository has not released
yet, the Desktop release workflow
packages the app on Windows, macOS and Linux, attests the installers and
publishes them with the version's CHANGELOG section. Run it by hand to retry a
failed release; to redo a published one, delete it first.

The workflow needs a `DESKTOP_RELEASES_TOKEN` secret: a fine-grained token with
read and write access to the contents of `JollyPixel/desktop`. Without it, the
workflow releases nothing.

A packaged app checks [update.electronjs.org](https://update.electronjs.org)
at start and then every hour. It downloads a newer release in the background,
offers to restart into it, and otherwise installs it at the next start.
Windows updates through Squirrel. macOS refuses updates to an unsigned app,
and Linux has no updater: download the new zip instead.

The builds are not signed yet. Windows SmartScreen warns before the first run.
macOS blocks a downloaded app: run `xattr -dr com.apple.quarantine JollyPixel.app`.

## ✨ Contributors guide

```bash
$ pnpm run test
$ pnpm run lint
$ pnpm run test:e2e
```

`test:e2e` launches the packaged app, so run `package` first.

## 📃 License

MIT
