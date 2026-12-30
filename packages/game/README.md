Builds a project's game, plays it and exports it

## 📌 About

The server and the studio run a project's game through this package, online
and offline. It depends on neither.

- `@jolly-pixel/game`: the game manifest and settings, offline Play and the
  game export, safe to import from browser code.
- `@jolly-pixel/game/node`: the built player, the physics packages a project
  installs and the Vite plugins that build the player.

## 💃 Getting Started

This workspace-private package is never published. Add it as a dependency:

```json
{
  "dependencies": {
    "@jolly-pixel/game": "workspace:*"
  }
}
```

Consumers load the built `dist/` output, so run
`pnpm --filter @jolly-pixel/game build` after a change.

## 👀 Usage example

```ts
import { createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  BUILT_IN_PHYSICS_ONLY,
  DEFAULT_LOOP,
  DEFAULT_PHYSICS,
  GameArchive
} from "@jolly-pixel/game";
import { BuiltPlayer } from "@jolly-pixel/game/node";

const player = new BuiltPlayer("./studio/dist");
const archive = new GameArchive({
  backend,
  settings: {
    game: { start: "scene-castle" },
    physics: DEFAULT_PHYSICS,
    loop: DEFAULT_LOOP,
    runtimeOptions: {}
  },
  physicsModules: BUILT_IN_PHYSICS_ONLY
});

await pipeline(
  Readable.from(await archive.zip(() => player.bundle(), "reachable")),
  createWriteStream("game.zip")
);
```

`backend` is the project's `AssetBackend` and `game.start` the id of its
first scene. Pass `new PhysicsPackages(root)` as `physicsModules` to ship an
engine the project installs. Any static HTTP server can serve the unzipped game.

## 📚 Documentation

- [Architecture](./ARCHITECTURE.md): the folders, the two player builds and
  offline Play.
- [Play and export](./docs/play.md): the manifest, the import map and the URLs a
  game is served from.

## ✨ Contributors guide

Read the [contributing guide][contributing] before submitting a change, and
[AGENTS.md](./AGENTS.md) for the rules the checks cannot enforce.

Run these commands from the monorepo root:

```bash
$ pnpm --filter @jolly-pixel/game test
$ pnpm --filter @jolly-pixel/game lint
```

> [!CAUTION]
> Include tests when adding a feature or fixing a bug.

## 📃 License

MIT

<!-- Reference-style links -->

[contributing]: ../../CONTRIBUTING.md
