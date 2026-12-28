# The project file

A project's settings live in `.jollypixel/project.json`, beside its assets.
Only the server writes it: Settings › Project edits it. Terms are defined in
the [glossary](../GLOSSARY.md).

The `JOLLY_PROJECT` environment variable picks the project, defaulting to
`packages/studio/project/`; `JOLLY_PROJECTS` picks a folder of them instead,
each served under `/p/<slug>/`, its folder name. `pnpm dev` hosts
`packages/studio/projects/` when neither is set. A project's packages resolve
from its own `node_modules` before the studio's. [Hosting](./hosting.md)
covers the rest of the server's environment, and
[accounts](./accounts.md#roles) the `access` section.

## Editors

`editors` and `kinds` list the editor and asset kind packages the project uses.
A new project lists every package of the studio it is created with. When a
studio update brings a new editor, existing projects get it from Settings ›
Project › General › **Available editors**, which lists the packages the studio
has and the project lacks. Adding an editor also adds the packages of the kinds
it opens and of their companions.

It takes a role that can edit the project settings. The project restarts:
everyone in it is disconnected for a moment, then reconnects, and sees the
addition after reloading the page. Files of the new kind already in the project
become assets of that kind. Settings cannot remove a package.

## Game

Settings › Project › Game sets how the game starts and runs.

- `game.start`: the default scene. Play and F5 run it; without one, they run
  the scene of the active tab.
- `physics`: the physics engine and the gravity, `y = -9.81` by default. The
  engine is Rapier (default), Box3D, or a [package](#physics-packages) the
  project installs. The player loads the engine before the
  first scene, prefabs included, that holds a component that uses physics: a
  RigidBody, or a voxel map with Collision on. A RigidBody a script adds while
  no loaded scene uses physics throws.
- `loop`:
  - Simulation rate: fixed updates per second, 60 by default. Physics steps at
    this rate.
  - Frame rate: Adaptive (default) renders at the display rate and halves it
    while frames keep missing the refresh. Display rate never halves. Capped
    renders at most Max FPS.
  - Smooth pacing: snaps frame times to the display refresh, off by default.
- `layers`: names for render layers 1 to 20 and collision layers 1 to 16, 32
  characters at most, stored by index with `""` for an unnamed layer. Every
  editor frame receives them at launch and on each change, and the scene
  editor shows them on its layer grids. They stay out of the game.

Offline, these settings are kept per browser, in `localStorage`, and every tab
of the offline data sees them.

### Physics packages

Install a physics backend in the project folder, next to `.jollypixel/`:

```bash
$ pnpm add @acme/physics.jolt
```

Settings lists it by its label the next time it opens, and changing the engine
takes a role that can edit the project settings. Installing takes access to the
folder, because the package's code runs in Play and in exported games. When the
selected package is missing, as after importing an archive on another server,
Settings marks it "not installed", scenes that use physics fail to load and the
export is refused. Offline, only Rapier and Box3D are available.

Writing one is covered by `docs/backends.md` of `@jolly-pixel/physics`.

## Storage

The `snapshot` section, set in Settings › Project › Storage: how long the
server waits after the last edit before writing an asset to disk (2 s by
default), and the longest it waits while the asset keeps changing (30 s). One
policy covers every asset kind.

## Kind filter

The `kindFilter` section lists the kinds the asset browser's kind filter
hides, set in Settings › Project › General › Editors & kinds.
