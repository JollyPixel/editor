# ThreeSceneGraph

`ThreeSceneGraph` implements the `SceneGraph` port of `@jolly-pixel/ecs`: it
mirrors actors into a `THREE.Scene`.

Importing `@jolly-pixel/backend.three` registers the three.js types on the
ECS `SceneBackend` interface, so `actor.node`, `sceneManager.graph`,
`world.audio` and the renderer's render components are `ThreeActorNode`,
`ThreeSceneGraph`, `GlobalAudio` and `ThreeRenderComponent` without a cast.
A script that imports only `@jolly-pixel/ecs` gets the same types once the
backend is in its compiler `types`.

## new ThreeSceneGraph(scene?)

The graph renders into `scene`, a new `THREE.Scene` by default. Each actor
gets a `THREE.Group` (`ThreeActorNode`) under its parent's group.
`applyLayers` writes the actor's layer mask on its group and every object
under it, down to nested actors, and keeps writing it on objects added later
at any depth. An object taken out of the group goes back to layer 0. `prune` removes every
scene child that is not a surviving actor group, including objects added to
the scene by hand. `createEnvironment` returns a
[`ThreeSceneEnvironment`](#threesceneenvironment), and `createAudio` a new
`GlobalAudio`. `postProcessing` (`null` by default) is the
[post-processing](renderer.md#post-processing) of every camera that has none
of its own; the scene environment sets it from the file's `glow`.
`meshResources` holds the [shared materials](../components/renderers.md#shared-materials)
and geometries of the graph's mesh and text renderers.

A seated actor's group sits in a socket group under its parent's group, so
the actor's group always holds its local pose and a `TransformControls`
attached to it edits that pose.

```ts
import { findActor } from "@jolly-pixel/backend.three";

world.sceneManager.graph.scene.add(helper);
actor.node.object3D.add(mesh);

/** The actor owning `object`, or one of its ancestors; `null` otherwise. */
const picked = findActor(hit.object);
```

Move an actor through `actor.transform`, not through its group.
`isVisibleInHierarchy(object)` is the walk of `transform.visibleInHierarchy`
over any `THREE.Object3D`.

### Render hints

The graph reads an actor's render hints, `actor.render` from
`@jolly-pixel/ecs`, when it creates the actor's group:

- `static`: the group's `matrixAutoUpdate` is off. Its matrix is recomputed
  only when `actor.transform` is written or the actor is re-parented.
- `batch`: `graph.batches`, a `RenderBatches`, draws the actor's meshes.
  `ThreeRenderer.draw` syncs it once per frame: it gathers the meshes of
  every batched actor, stopping at nested actors, and draws the meshes that
  share a material, shadow flags, layers, render order and vertex attributes
  as one `THREE.BatchedMesh` under `batches.root`. A group needs two meshes
  or more; the source meshes stay in place, hidden. Moving or hiding a
  batched actor, or adding and removing objects anywhere under it, updates
  its batch on the next frame. Adding a mesh to a batch keeps the other
  meshes in place while the batch has room left.

A mesh is never batched when it has children, is instanced, skinned, morphed,
has several materials or a partial draw range. Changing a batched mesh's material,
geometry, shadows, layers or render order moves it to another batch;
editing the vertices of its geometry in place is not followed. The batch owns
the `visible` flag of a batched mesh: it keeps the value the mesh had when
it joined and ignores later writes, so hide a batched mesh through its actor
or a parent object.

`graph.batches.showSources()` detaches the batch group and restores original mesh visibility for picking between frames. The next sync reuses the batches.

`graph.dispose()` restores every batched mesh and frees the batches.

## ThreeSceneEnvironment

Applies an ECS `EnvironmentFile` to the graph's scene.

```ts
class ThreeSceneEnvironment implements SceneEnvironment {
  readonly sun: THREE.DirectionalLight;
  readonly ambient: THREE.HemisphereLight;
  fallbackSky: THREE.Node | null;

  constructor(
    graph: ThreeSceneGraph,
    world: World,
    options?: { room?: BakedRoomEnvironment | null; }
  );

  apply(file: Readonly<EnvironmentFile>): void;
  copySunDirectionTo(target: THREE.Vector3): THREE.Vector3;
  aimSun(center?: THREE.Vector3Like, distance?: number): void;
  dispose(): void;
}
```

`graph.createEnvironment(world)` returns one without a loaded room map.

- The constructor adds `sun`, its target and `ambient` to the graph's scene, both at intensity 0. They stay in the scene for the environment's lifetime, so applying a file never adds or removes a light.
- `apply(file)` sets the sky, lights, fog, reflections, the renderer's tone mapping and exposure, and the graph's `postProcessing` for `glow`. It also stores the file in `graph.environment`. It keeps one `scene.fog` per fog kind and one sky `THREE.Color`, and updates them in place, so applying new values recompiles no material.
- `fallbackSky` is the background node drawn while the applied sky is `none`, and `null` (the default) clears to the renderer's clear color. Setting it takes effect at once. Editors use it for a backdrop that follows their theme.
- The `day` and `night` skies read the sun direction through a uniform: moving the sun keeps the same sky node and shader.
- The `room` reflections use [BakedRoomEnvironment](baked-room-environment.md). Given `options.room`, the map is set during the first `apply`. Otherwise it loads in the background, is set once it arrives and the world is invalidated. A failed load logs a warning. Without a renderer `source`, no map is loaded.
- Changing the glow `strength` or `radius` keeps the same post-processing function, so camera pipelines are not rebuilt.
- `aimSun(center, distance)` places the sun `distance` units from `center` along the sun direction and aims it at `center`. Without arguments it reuses the last ones (the origin and 24 at first). Editors call it to follow the camera with sun shadows.
- `dispose()` removes the lights, clears the sky, fog, reflections, glow and `graph.environment`, and restores the renderer's tone mapping and exposure from before the constructor.
