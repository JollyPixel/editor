# Play and export

How the player gets a project's game, online, offline and once exported.

## Game manifest

The player reads `game.json`, served by `GET /api/game?start=<scene id>`. Without
`start` the project's default scene is used, so `/play/` alone is a link to the
game. People without an account open it once the project lets guests in. It
holds the start scene, the project's physics, game loop and voxel map settings,
a catalog of every asset the account opens, and `artifacts`, the URL of each
asset's build relative to `game.json`.

Loaders use project paths: the player turns every fetch of one into its build
URL. An artifact is built on its first request, then cached for good while its
revision is current.

## Scripts and import map

A script's build sits under `modules/` at its project path plus `.js`, so
relative imports resolve on their own and `util.ts` and `util.js` keep apart.

The server writes the player's import map into the page. It resolves:

- three.js and the engine, to the player's own copy;
- each script the account opens, under every form a relative import may use;
- `jolly:physics/<engine>`, to the player's Rapier and Box3D, and to
  `/api/game/physics/backend.js` for a physics package the project selected. The
  player imports only the selected engine, for a scene that uses physics.

A script added after the page loaded is missing from the map until the next Play.

## Game export

`GET /api/game/export` streams a zip as each asset builds. It holds the player as
`index.html`, the project's physics engine, the artifacts at the paths Play
serves them from, and a manifest starting from the default scene. The exported
player calls no API: it reads the `game.json` beside the page.

By default only the scenes and what they reach are built. `?assets=all` builds
every asset whose kind has a build.

## Offline Play

Offline, the tab that owns the asset back-end answers the same URLs as the
server, over the `jolly-play:<name>` `BroadcastChannel`. A service worker,
`play/sw.js`, relays the requests of a play window opened with
`?offline=<name>`.

- Service workers need https or localhost: elsewhere, Play is hidden offline.
- The owner repeats its acceptance every second while it works. A request that
  hears nothing for five seconds answers `project-unavailable`.
- A play window the worker did not serve reloads once.

## GPU timings

"Play with profiler" also measures GPU time, as does `?gpu-time` on the Play
page. A device without GPU timings still reports CPU spans and draw counts.
