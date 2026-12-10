# AGENTS.md

## Builds

- `vite build` writes five targets to `dist/`: `main/main.js` (ESM),
  `preload/app/app.cjs`, `preload/studio/studio.cjs`, `server/main.mjs` and
  `renderer/`. Sandboxed preloads cannot be ES modules nor `require` a
  local file, so each preload is one bundle in its own folder. Node targets
  never split: `BUILD_FOLDER` is resolved from `import.meta.dirname`.
- The server entry inlines `@jolly-pixel/studio` (it exports raw `.ts`, which
  Node does not strip under `node_modules`) and imports every other package.
  The build fails on a package missing from `dependencies`: add it there, so
  `pnpm deploy` ships it. Anything only Vite bundles is a devDependency.
- `dev` serves the studio's `dist/`: run `build:studio` after a shell
  change. Workspace dependencies load from their own `dist/` as usual.
- Package through `scripts/package.ts`, never the Forge CLI: the CLI refuses
  pnpm's isolated layout, which the app never reads since `app.asar` holds
  only `package.json` and `dist/`.

## Gotchas

- Signing needs `windowsSign` twice: Forge's Squirrel maker does not inherit
  `packagerConfig.windowsSign`, and without its own the installer and
  `Update.exe` stay unsigned.
- Windows signing uses SHA-256 only: windows-sign's default SHA-1 then
  SHA-256 pair fails on the `.ps1` shims in the deployed `node_modules/.bin`,
  which hold one signature.
- The release workflow renames installers before hashing them: GitHub turns
  spaces in asset names into dots, and `SHA256SUMS` must match the downloads.
- Keep Electron's `RunAsNode` fuse on: the server entry and the golem launcher
  both run the app binary with `ELECTRON_RUN_AS_NODE`.

- `main.ts` only lets `electron-squirrel-startup` handle the Windows
  installer's `--squirrel-*` runs, which must quit before any window or
  server, then imports `desktop.ts`. Start-up code goes in `desktop.ts`.
- The Squirrel maker's `name` is the Windows install folder and the update
  feed's package id: renaming it strands installed apps on their version.
  Without it, Forge derives an invalid id from the npm scope.
- Electron reads no SVG icon. `build` first renders `assets/*.svg` to the
  gitignored `icon.png`, `.ico` and `.icns`; a bare `vite build` does not.
- `ready` fires only after the ESM main entry finishes evaluating. A top-level
  `await app.whenReady()` never resolves: chain `.then()` instead.
- In the server, `process.execPath` is the Electron binary: without
  `ELECTRON_RUN_AS_NODE`, which the server entry sets, a child spawned from it
  opens a second app window instead of running a script.
- Electron takes `app.getPath("userData")` from `--user-data-dir`, which
  `ElectronSession` sets to a fresh folder per launch.
- The golem launcher in `userData` is rewritten at every start: on Windows
  the app's path names its version, which an update changes.
- The local server's port is remembered on purpose: IndexedDB, the offline
  Play worker and `localStorage` are scoped to the origin, port included.
- `ipcRenderer.invoke` rejects with `Error invoking remote method '<channel>':`
  before the main-process message. The preload strips that prefix so pages
  show the message alone; keep it in step with Electron's wording.
- With the title bar hidden, an `app-region: drag` area moves the window even
  under a popover or dialog. Anything clickable that can cover the studio
  header needs `app-region: no-drag`, as ui overlays and the console have.
