# AGENTS.md

## Builds

- The dev server compiles editor pages (`jollypixel.editor.page`) from source,
  but every workspace dependency loads from `dist/`. After changing ui,
  editor.host, network, server, asset-server or an asset package, rebuild it,
  or run `pnpm run build:deps` to rebuild them all.
  `pnpm run dev:editors` watches ui, editor.host and the pixel-art lib.
- Editors and kinds under `packages/editors` and `packages/assets` resolve by
  name from those folders (`StudioFiles.openProject` in `node/StudioFiles.ts`). Add
  one to `package.json` only when studio code imports it, so the `^...` filter
  skips the others: rebuild with `build:deps`.
- Open the project with `StudioFiles.openProject` and take the backend's seed
  and shell preferences from `backendFiles`: a bare `Project.open` gets no
  package folders and an empty template.
- `StudioFiles` finds every file from the root it is given. The desktop app
  imports it as `@jolly-pixel/studio/node/StudioFiles.ts`: the exports check
  accepts only `./src/` targets, so the package declares no `exports`. Only
  `node/workspace.ts` (`WORKSPACE_STUDIO`) locates the workspace from
  `import.meta.dirname`. Perf and tests open the workspace project with
  `openWorkspaceProject(settings)`.
- Game export ships the player from `dist/` (`BuiltPlayer`), except under
  `pnpm dev`: `vite/player/DevPlayer.ts` builds it from the sources on the
  first export and again once a module it imports changes.
- The back-end serves `/play/`, not Vite, to write the scripts into the
  player's import map: it claims the route from the pages `editorPages`
  serves (`ServedPages.claim`). A bare
  specifier a script may import needs a module in `src/play/modules/` and an
  entry in `PLAYER_MODULES` (`vite/player/modules.ts`).
- Offline Play goes through the play worker (`play/sw.js`), built on its own
  by `vite/player/offlinePlay.ts`: keep `src/play/offline/playWorker.ts` and
  what it imports free of DOM code. `studio.bundle.spec.ts` refuses `customElements`
  in it. The static build writes `play/player.zip` for the offline export;
  `pnpm dev` serves it from `DevPlayer`.
- A kind handler's dependency that only the offline back-end imports is found
  late by Vite, which then reloads every page, the tab serving offline Play
  included. Exclude such an ESM dependency from `optimizeDeps` in
  `vite.config.ts`, as `opentype.js` is.
- On Windows, a recursive `fs.watch` fires `change` when a file is read. A
  watcher must compare mtime and size before treating an event as a rebuild,
  as `vite/pages/DistSnapshot.ts` does.

## Project

- `project/` is gitignored. Its `.jollypixel/project.json` is written once from
  `STUDIO_PROJECT_FILE` (`node/projectTemplate.ts`); a new editor or kind
  reaches an existing project from Settings › Project › General › Available
  editors. With `JOLLY_PROJECT`, `pnpm dev` compiles only the packages that
  project lists and offers none: add them to its file by hand.
- `pnpm dev` hosts the gitignored `projects/` folder unless `JOLLY_PROJECT` or
  `JOLLY_PROJECTS` is set (`vite/project/devProjects.ts`); `dev:e2e` keeps
  one project at `/`. Perf scripts that open the running studio at `/` need
  `JOLLY_PROJECT=project`.
- `test/api/` drives the server's routes through the studio's API clients; the
  server's own specs call its routes with `fetch`.
- The `projects` Playwright project (`test/e2e/projects/`) runs against a
  second dev server, `serve.ts`, hosting a fresh `JOLLY_PROJECTS` folder on
  disk. Its tests run in order: the first one registers the server owner.
