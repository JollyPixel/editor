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
- **Pluggable backends: done** (2026-12-28).

## Pluggable backends

A project can install and select a backend package; see
[Writing a backend](docs/backends.md). Left open:

- [ ] Run the shared cases against a backend in the browser before a project
      switches to it. They use `node:assert/strict`, which needs a browser
      replacement.
- [ ] Install a backend without access to the project folder. It needs an
      upload, and a project right of its own because the code runs in Play and
      in exported games.
- [ ] Serve a separate `.wasm` file beside the module. Today a backend inlines
      it.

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
