# AGENTS.md

## Boundaries

- A component type ships in its asset kind package: the definition in its
  `jollypixel.runtime` entry and the slot kinds in `jollypixel.sceneComponents`
  (see `assets/model`). Its forms go in the kind's editor, under
  `jollypixel.scene`. Never add one by editing this workspace; the built-in
  ones live in `assets/scene`.
- This workspace depends on no component package. Its standalone page edits a
  seed scene; try components through the studio.
- Each component kind sets `category` (`SceneComponentPackage.ts` in
  `editor.host`), which groups the Add component menu. There are no actor
  presets: actors start empty.
- New viewport click behavior goes in `ViewportClick`, not in another component
  gated on modifiers.

## Gotchas

- An actor's `node.object3D` also holds the selection highlight's box and
  outline. Measure what an actor draws with `SceneBinding.contentBounds()`,
  not `Box3.setFromObject`.
- A folder has no live actor: `SceneBinding` builds each actor under
  `tree.actorParentId()`, its nearest actor ancestor, so find an actor's live
  parent there, not in `parentId`.
- A template and its descendants have no live actor: their instances build
  them under path ids. Only while `TemplateIsolation` holds a template is it
  built, under its document ids.
- A plain `THREE.Raycaster` only hits layer 0. Pick actors with
  `actorRaycaster()` from `actorHit.ts`, which hits every layer, or actors
  moved to another layer become unclickable.
- Never parent fat lines (`LineSegments2`) under an actor's node: they are
  meshes, so highlights and `contentBounds()` would treat them as content.
  `ColliderOutline` keeps its lines under the scene root for that reason.
