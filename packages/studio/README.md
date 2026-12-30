<p align="center">
  <img src="./docs/banner.png" alt="JollyPixel">
</p>

One project, its assets and one editor per tab

## 📌 About

Private app that opens each asset of one project in its editor page. Its back-end, `@jolly-pixel/server`, runs one asset back-end (`@jolly-pixel/asset-server`) for every editor, with the accounts and the HTTP API. Design notes live in [ARCHITECTURE.md](./ARCHITECTURE.md).

## 🚀 Running the studio

```bash
$ pnpm install
$ pnpm -r build
$ pnpm --filter @jolly-pixel/studio dev
```

The dev server hosts a folder of projects, `projects/`, at `/p/<slug>/`, with the projects page at `/`. Its first run creates the folder with one project, `playground`: register from `/p/playground/` and that account owns the server. Set `JOLLY_PROJECT` to serve a single directory at `/` instead, or `JOLLY_PROJECTS` to host another folder.

Outside the dev server, the project root defaults to `project/`, seeded on first boot. A missing `.jollypixel/project.json` is written with every key at its default value. The packages `.jollypixel/project.json` lists resolve from the project's `node_modules`, then from the studio's; an entry starting with `./` names a folder of the project. The dev server restarts when that file changes.

| Query parameter | Effect |
|---|---|
| `?offline` | Run the asset back-end in the browser (IndexedDB) |

The dev server compiles each editor page from source and bundles the workspace packages they import, such as `@jolly-pixel/ui` and `editor.host`, from `dist/` when it starts. A rebuilt package reaches the studio only after a dev server restart. Rebuild every workspace dependency with:

```bash
$ pnpm --filter @jolly-pixel/studio build:deps
```

## 📖 Using the studio

[docs/shell.md](./docs/shell.md) covers the shell's pages, tabs and export, [docs/people.md](./docs/people.md) access, agents and the audit, and [docs/project.md](./docs/project.md) the project file and its game settings. How Play and the export serve the game is in `docs/play.md` of `@jolly-pixel/game`.

## 🌐 Hosting

The studio ships as a Node.js server hosting one or several projects, documented in the `docs/` of `@jolly-pixel/server` (`hosting.md`, `vps.md`), or as a static build without a server or accounts. Build the static one and serve `dist/`:

```bash
$ pnpm --filter @jolly-pixel/studio build:static
```

## 🧪 Tests and checks

```bash
$ pnpm --filter @jolly-pixel/studio test
$ pnpm --filter @jolly-pixel/studio typecheck
$ pnpm --filter @jolly-pixel/studio lint
$ pnpm exec playwright install chromium
$ pnpm --filter @jolly-pixel/studio test:e2e
```

The unit tests run in four processes, and all but the bundle specs share theirs: undo what a spec changes on `window`, `document` or a timer.

[perf/README.md](./perf/README.md) explains how to measure the studio and A/B a change.

## Contributors Guide

If you are a developer **looking to contribute** to the project, you must first read the [CONTRIBUTING][contributing] guide.

## License

MIT

<!-- Reference-style links for DRYness -->

[contributing]: ../../CONTRIBUTING.md
