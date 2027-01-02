Scene editor for actors and their components

## 📌 About

Private editor workspace for `@jolly-pixel/asset.scene` scenes, booted through `@jolly-pixel/editor.host`.

The Scene pane picks the scene's environment and edits it with the environment editor's form. Dragging a value previews it in the viewport; releasing it stores it in the environment asset, which every scene using it shares. Undo and redo cover these changes with the scene's own.

The top bar's Preview group runs the script behaviors marked `@EditorPreview()` in the viewport, such as a moving platform. Play and Pause share one button, whose icon shows what a click does: Pause freezes the behaviors where they are and Play resumes them. Stop puts every actor back at its saved transform, and Play then starts the behaviors from the beginning. Whether the preview plays when the scene opens is a personal preference (Preview scripts, on by default) that Stop and Play also set. A selected actor stays at its saved transform, and moving an actor restarts its behaviors. Nothing a previewed behavior changes is saved, and every actor goes back to its saved transform when the preview stops.

Hold `H` to inspect the scene without overlays. Release the key or click to restore the previous view. The Selection highlights button hides your actor outlines without hiding collaborator selections, transform tools or colliders. In Scene preferences under View, enable Selection bounds for boxes or X-ray selection to see through other objects. Both are off by default. Focusing a component with a visible helper leaves the helper in place of the actor outline.

`Ctrl+C` and `Ctrl+V` copy the selected actors and folders, or the focused component, to any scene, including one in another tab or window. Pasted actors keep their place in the world and land after the last selected actor; a component lands on every selected actor. The templates that copied instances use come along. Links to actors the scene does not have are dropped, and the activity log says how many.

The viewport follows Batch settings on actors, folders and templates, including templates from other scenes. Static transforms apply in Play. In the editor, actors remain movable and individually selectable.

The Draws tab of the profiler dock, opened from the toolbar Profiler button or `Ctrl+Shift+P`, reports draw calls from the last rendered viewport frame, including editor overlays. It also shows active batches and a separate inventory of source meshes and materials before camera culling. Group estimates count distinct geometry and material pairs. Different layers, shadow flags or vertex layouts can split a batch.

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
