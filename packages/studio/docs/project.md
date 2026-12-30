# The project file

A project's settings live in `.jollypixel/project.json`, beside its assets. The
server writes it when someone edits Settings › Project. Its `access` section is
documented in `docs/access.md` of `@jolly-pixel/server`.

Packages resolve from the project's own `node_modules` before the studio's.

## Editors

`editors` and `kinds` list the packages the project uses. A new project lists
every package of the studio that creates it. When a studio update brings a new
editor, add it to an existing project from Settings › Project › General ›
**Available editors**, which also adds the kinds it needs.

Adding one restarts the project: everyone is disconnected for a moment and sees
the new editor after reloading the page. Files of the new kind already in the
project become assets. Settings cannot remove a package.

## Game

Set in Settings › Project › Game. Offline, these settings are kept per browser.

- `game.start`: the default scene. Without one, Play and F5 run the scene of the
  active tab.
- `physics`: the gravity, `y = -9.81` by default, and the engine: Rapier
  (default), Box3D or a [package](#physics-packages). The engine loads only for
  scenes that hold a RigidBody or a voxel map with Collision on. A script that adds
  a RigidBody while no loaded scene uses physics throws.
- `loop`:
  - Simulation rate: fixed updates and physics steps per second, 60 by default.
  - Frame rate: Adaptive (default) halves the display rate while frames keep
    missing the refresh. Display rate never halves. Capped stops at Max FPS.
  - Smooth pacing: snaps frame times to the display refresh, off by default.
- `layers`: names for render layers 1 to 20 and collision layers 1 to 16, 32
  characters at most. Only the editors show them.

### Physics packages

Install a physics backend in the project folder, next to `.jollypixel/`:

```bash
$ pnpm add @acme/physics.jolt
```

It then appears in Settings, except offline. Its code runs in Play and in exported
games, so installing one takes access to the folder.

When the selected package is missing, as after importing an archive on another
server, scenes that use physics fail to load and the export is refused.

Writing one is covered by `docs/backends.md` of `@jolly-pixel/physics`.

## Storage

`snapshot`, in Settings › Project › Storage, sets when the server writes an asset
to disk: 2 s after its last edit by default, and at least every 30 s while it keeps
changing.
