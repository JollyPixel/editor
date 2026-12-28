# AGENTS.md

- A bare specifier a script may import needs a module in `src/player/modules/`
  and an entry in `PLAYER_MODULES` (`src/node/playerModules.ts`).
- Import Vite lazily in `src/node/`: the production server and the desktop app
  load this entry without it.
- Keep `src/offline/playWorker.ts` and what it imports free of DOM code. The
  studio's `studio.bundle.spec.ts` refuses `customElements` in it.
- The studio compiles the player from `index.html` and `src/`, but loads the
  rest of this package from `dist/`: rebuild after a change outside `src/player/`.
