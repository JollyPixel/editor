# Play

Play runs the project's game in the player, its own `jolly-play` window.
Terms are defined in the [glossary](../GLOSSARY.md).

## Game manifest

The player reads `game.json`, served by `GET /api/game?start=<scene id>`: the
start scene, a catalog of every asset the account opens at its project path,
`artifacts`, the URL of each asset's build relative to `game.json`, and the
project's physics, game loop and voxel map settings.

The player turns every fetch of a project path into its build URL, so a loader
that resolves a path uses project paths. A script's build sits under
`modules/` at its project path plus `.js`, so its relative imports resolve on
their own and `util.ts` and `util.js` keep apart. An artifact is built on its
first request and served for good while its revision is current.

The server writes the player's import map before its first module: three.js
and the engine resolve to the player's own copy, and each script the account
opens, under every form a relative import may name it, to its build. A script
added after the page loaded is missing from the map until the next Play.

The map also names each physics engine, as `jolly:physics/<engine>`: the
player's own Rapier and Box3D, and the project's
[physics package](./project.md#physics-packages) when it selected one, served
at `/api/game/physics/backend.js`. The player imports only the selected engine,
and only for a scene that uses physics.

## Switching scenes

A script passes a scene ref to `sceneManager.loadSceneAsset`: a scene's asset
ID, or its project path with or without `.scene.json` (`levels/level-2`). The
player looks it up in the game manifest's catalog, then loads the scene and
its prefabs, reusing the files already loaded. A path stops matching once the
scene is renamed or moved.

## Game export

`GET /api/game/export` streams a zip as each asset builds, with
`?assets=all` to build every asset whose kind has a build. It holds each
artifact at the path Play serves it from, the built player as `index.html`
with an import map of the exported scripts, and a game manifest starting from
the default scene. From the hosted server, it ships only the
project's physics engine. A `jolly-game` meta in the page tells the player to read
`game.json` beside it instead of the studio API. The
[export dialog](./shell.md#export) offers it as the Web target.

## Offline Play

Offline, the tab that owns the offline back-end answers the game's requests on
the `jolly-play:<name>` `BroadcastChannel`: the player page with its import
map, the game manifest, the builds, the script modules and the export zip, at
the same URLs as online. The owner repeats its acceptance every second while
it works; a request that hears nothing for five seconds answers
`project-unavailable`.

The play worker, a service worker at `play/sw.js` scoped to `play/`, relays
the requests of a play window opened with `?offline=<name>`; the shell
registers it when it starts offline. A play window the worker does not
control yet reloads once. Scripts build in that tab with TypeScript, loaded on
the first script build. The export ships the player from `play/player.zip`,
which the static build writes. Service workers need https or localhost:
elsewhere, Play is hidden offline.

## GPU timings

Play with profiler creates the renderer with `gpuTime: true`. The Play page also accepts `?gpu-time`. Regular Play leaves timing off by default. Unsupported devices retain CPU spans and draw counts.
