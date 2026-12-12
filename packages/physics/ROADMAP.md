# @jolly-pixel/physics: ROADMAP

Open subjects for the physics contract, its backends and the studio around
them, roughly in the order they pay off. Each one is sized for a session or
two. A subject that changes the contract ends with both backends passing
`BODY_LIFECYCLE_CASES` and `SIMULATION_CASES`, then the tests of `physics`,
`physics.rapier`, `physics.box3d`, `backend.three`, `voxel.renderer`,
`editor.scene` and `studio`, `pnpm run typecheck` and `pnpm run lint`.

The rule that keeps the contract engine-neutral: a feature joins it only when
Rapier and Box3D can both provide it, and a shared case pins the behaviour
they must agree on. What only one engine does stays behind its adapter's
`native` field.

## Status

- **Contract and Rapier backend: done** (2026-11-06).
- **Box3D backend: done, experimental** (2026-12-12). `physics.box3d` runs
  box3d.js 0.1.1 and passes the shared cases. The contract gained shape casts,
  overlaps, collision groups and contact touches. Exported games ship only
  their engine.

## Pluggable backends

**Goal:** the studio names no backend package, and a project can use a
backend published on npm by someone else, with no change to the studio,
server or player.

Today a backend is wired into five places:

- `server/src/project/ProjectSections.ts`: `PHYSICS_ENGINES` is a closed
  `z.enum`, so the project file rejects any other engine.
- `studio/src/play/gamePhysics.ts` and `studio/src/play/physics/<engine>.ts`:
  one static `import()` per engine.
- `studio/package.json` and `studio/tsconfig.json`: a dependency and a
  reference per backend.
- `server/src/game/PlayerPhysics.ts`: export pruning relies on the
  `src/play/physics/<engine>.ts` file layout of the studio.
- `studio/src/shell/settings/project/ProjectPhysics.ts`: a label per engine.

Direction:

- [ ] **Backend module convention**, in the contract: a backend package's
      entry exports one `PhysicsBackendModule` (`name`, `label`,
      `contract` version, `load(): Promise<PhysicsBackend>`). `physics.rapier`
      and `physics.box3d` adopt it. The contract version lets a player refuse
      a backend built for another major of `@jolly-pixel/physics`.
- [ ] **Open engine reference** in the project file: replace the enum with a
      reference to the module, such as `{ package: "@jolly-pixel/physics.rapier" }`,
      and migrate the stored `"rapier"` and `"box3d"` values. Built-in backends
      become entries of a registry the studio ships, not schema members.
- [ ] **One loading path**: the player imports a fixed specifier, such as
      `jolly:physics-backend`, which the play page's import map points at the
      chosen module. `gamePhysics.ts` then has no per-engine branch, and the
      export keeps exactly the module the import map names, which replaces the
      `PlayerPhysics.ts` file-layout convention.
- [ ] **Delivery of third-party packages**: reuse the per-project custom
      packages planned for scripts: vendored ESM `.js` and `.d.ts` in the
      project, declared in a `project.json` `imports` section that feeds the
      import map. A backend is then one such package, picked in the physics
      settings.
- [ ] **Shared contract instance**: a vendored backend must import
      `@jolly-pixel/physics` through the import map (already a player module),
      never bundle its own copy, so constants and types are the same objects.
      Check it at load time.
- [ ] **Settings UI**: list the built-in registry plus the project's packages
      that export a `PhysicsBackendModule`; show the module's `label`.
- [ ] **Conformance in the browser**: a "Check backend" action that runs the
      shared cases against a candidate backend before a project switches to
      it. The cases use `node:assert/strict`, which needs a browser
      replacement or an assert-free runner.

Open questions:

- Fetch from npm at the server (install, build to ESM, vendor into the
  project) or have the user drop a prebuilt bundle? The first one needs a
  sandboxed build step on the server.
- Trust: a backend runs arbitrary code in play mode and in exported games,
  the same trust level as scripts. Which project right may change it?
- WebAssembly delivery: inline (base64 in the JS, as both current backends
  do) or a separate `.wasm` asset the export must also keep.
- Do built-in backends stay prebuilt studio chunks, or become vendored
  packages like third-party ones?

## Character controller

**Goal:** a kinematic character that walks, climbs steps and slides along
walls with the same feel on every backend.

- [ ] A `CharacterController` component in `physics/ecs`, built on the
      contract's `castShape()` and `overlapShape()` only: move and slide,
      step-up height, max slope, snap to ground, `grounded` and the ground
      normal.
- [ ] Shared cases for what it guarantees: no tunnelling through a wall,
      stops on a slope steeper than the max, climbs a step lower than the
      step-up height.
- [ ] A scene component kind with presets, and a BallGame-like sample.

Do not wrap Rapier's `KinematicCharacterController` or Box3D's mover
functions: each would behave differently, which is the coupling this package
exists to avoid. An adapter may later speed up the queries behind it.

## Joints

- [ ] Contract joints both engines have: fixed, revolute (hinge), prismatic
      (slider), spherical and distance, with limits, motors and springs.
      `PhysicsWorld.createJoint(desc)` returns a `PhysicsJoint` with
      `remove()`.
- [ ] Shared cases per joint kind: a hinge keeps its anchor and swings
      within its limits, a slider moves along its axis only.
- [ ] A scene component referencing another actor's `RigidBody`, and
      handles in the scene viewport.

## Shapes

- [ ] **Convex hull** from points: both engines have it. The scene editor's
      "Fit to mesh" could build one from the actor's geometry.
- [ ] **Heightfield** for `terrain.renderer`: both engines have one, with
      different sample layouts, so each adapter converts.
- [x] Trimeshes collide on front faces only, on both backends, and their
      shared edges are smooth (Rapier `FIX_INTERNAL_EDGES`, Box3D welded
      indices).
- [ ] Smooth the edge where two Box3D trimeshes meet, such as voxel chunk
      boundaries: Rapier already does.

## Collision groups in the editor

The contract and scene data have `groups`, but nothing edits them.

- [ ] Named layers (up to 16) in the project's physics settings.
- [ ] A layer picker on each collider in the scene inspector, writing
      `groups.memberships` and `groups.filter`.
- [ ] Query helpers that take layer names in scripts.

## Engine tuning

- [ ] An optional per-engine `tuning` record in the project's physics
      section, kept out of scene data: Box3D sub-steps (fixed at 4 today),
      Rapier solver iterations. A backend ignores the keys of others.
- [ ] Box3D's multi-threaded build needs cross-origin isolation
      (COOP/COEP); decide if the player and exported games can serve it.

## Box3D follow-ups

- [ ] Play BallGame on Box3D in the studio and in an exported game, in a
      real browser. Only Node.js tests and the production build have run so
      far.
- [ ] Export from the dev player (`studio/vite/player/DevPlayer.ts`) still
      ships every backend; only the built player prunes.
- [ ] A bench comparing both backends on a stacking scene and a voxel map:
      step time, contact drain, queries.
- [ ] Track box3d.js releases: the binding lags upstream Box3D, and both are
      0.x. `@endel/box3d` is the alternative binding if snapshots matter.

## Snapshots and determinism

Only needed for networked physics (rollback, late join).

- [ ] Rapier has `takeSnapshot()`. Of the Box3D bindings, only `@endel/box3d`
      can save and restore a world. Add an optional capability to the contract
      (`PhysicsWorld.snapshot?`) rather than a required method, and test it
      only on the backends that have it.
