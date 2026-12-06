Scene editor for actors and their components

## 📌 About

Private editor workspace for `@jolly-pixel/asset.scene` scenes, booted through `@jolly-pixel/editor.host`.

The Scene pane picks the scene's environment and edits it with the environment editor's form. Dragging a value previews it in the viewport; releasing it stores it in the environment asset, which every scene using it shares. Undo and redo cover these changes with the scene's own.

The Inspector sets the Static and Batch rendering hints of an actor, a folder or a template; every actor inside inherits a folder's or a template's hints in Play. The Rendering pane counts the meshes and materials the viewport draws per folder and template, and offers to batch a group when batching would save draws.

The [ROADMAP](./ROADMAP.md) lists what comes after v1.

## 🚀 Running the editor

```bash
$ pnpm install
$ pnpm --filter @jolly-pixel/editor.scene dev
```

The dev server seeds one scene with a camera, a sun and a sky light under `assets/`; delete that directory to seed it again. Scenes created afterwards, here or in the studio, start empty.

The standalone editor offers only the built-in component types (camera, light, mesh, text, script and rigid body). Component types from other packages, such as voxel maps and voxel models, come from the project file, so open the scene editor through the studio to use them. Text needs a font asset, and fonts are imported through the studio. The editor also opens `texture` assets (images) itself, for the texture uniforms of a mesh shader. A mesh with a shader hides its material rows and shows the shader's uniforms instead.

`window.sceneEditor.editing` exposes the document, history, selection and actions from the console.

## 🧪 Tests and checks

```bash
$ pnpm --filter @jolly-pixel/editor.scene test
$ pnpm --filter @jolly-pixel/editor.scene typecheck
$ pnpm --filter @jolly-pixel/editor.scene lint
$ pnpm --filter @jolly-pixel/editor.scene test:scenario
```

Unit tests do not mount Lit elements. `test:scenario` covers panes, viewport picking and the gizmo by playing a user story in installed Chrome; see [the scenario guide](./test/scenario/README.md).

## Contributors Guide

If you are a developer **looking to contribute** to the project, you must first read the [CONTRIBUTING][contributing] guide.

## License

MIT

<!-- Reference-style links for DRYness -->

[contributing]: ../../../CONTRIBUTING.md
