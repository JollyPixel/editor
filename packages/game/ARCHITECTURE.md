# Architecture

```mermaid
flowchart LR
    Assets["asset back-end<br/>builds by revision"] --> Playable["PlayableGame"]
    Playable --> Manifest["GameManifest"] --> Player["player page"]
    Playable --> Archive["GameArchive"] --> Zip["game zip"]
    Bundle["PlayerBundle"] --> Archive
```

- `src/settings/`: the sections a game reads, with their schemas and defaults.
- `src/manifest/`: `game.json`, script modules and physics imports.
- `src/play/`, `src/routes/`: the game a peer may open, and the routes serving it.
- `src/export/`: the player bundle and the zip.
- `src/offline/`: the routes answered by a tab, through the play worker.
- `src/window/`: the play page's URL (`PlayLaunch`) and the messages between
  the studio and the play window.
- `src/player/`: the page itself. No other folder imports it. `PlayReports`
  owns what it tells the studio.
- `src/node/`: file access and the Vite plugins.

This package owns no session or access right. `PlayableGame` takes an `opens`
predicate, and the server checks who may export. `PlayableGame` and
`GameArchive` read an installed physics engine through `PhysicsModules`:
`PhysicsPackages` in Node.js, `BUILT_IN_PHYSICS_ONLY` offline.

## Two player builds

`index.html` is compiled twice:

- Play: with the studio's pages, so it shares their three.js chunk. The host
  writes the scripts an account opens into its import map.
- Export: on its own by `PlayerBuild`, with relative URLs and
  `import.meta.env.JOLLY_EXPORT` set to `true`. That constant makes the player
  read `game.json` beside the page, and drops the stats stream.

Every studio build writes the second one to `play/player.zip`, which the hosted
server and the offline export both read. `pnpm dev` builds it on the first
export, and again once a module it imports changes. The zip lists the files
each physics engine adds to the player, so `PlayerBundle.withPhysics` can leave
out those the project's engine does not load.

## Offline Play

`OfflineGame` answers a request; `OfflinePlayHost` and `OfflinePlayClient` relay
it over the `BroadcastChannel`.

The play worker is built as one classic script: in the studio's build, the `ui`
chunk group takes zod, and a worker sharing that graph would load lit.
