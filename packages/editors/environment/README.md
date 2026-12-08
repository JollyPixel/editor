Environment editor

## 📌 About

Private editor workspace for `@jolly-pixel/asset.environment` environments, booted through `@jolly-pixel/editor.host`.

- Two tabbed panes edit the sections of the file: Lighting holds sky, sun, ambient light, reflections and voxel lighting; Effects holds fog, tone mapping and glow. Dragging a number or a color previews it; releasing it stores the change.
- The viewport lights three spheres (rough, glossy and metal), a crate and a glowing block above a ground plane with the engine's `ThreeSceneEnvironment`, the one a game uses.
- Undo and redo (Ctrl+Z, Ctrl+Y) revert section changes.

Scenes pick their environment in the scene editor's Scene pane, which also shows this form for the picked environment, so it can be tuned while looking at the scene. The voxel map and voxel model editors preview a map or a model in any project environment from their view settings.

## 📦 Library

The package root exports what another editor needs to edit an environment it opened:

- `EnvironmentEdits` wraps an `EnvironmentDocument` and the room's grants. `preview(change)` shows a change without storing it, `commit(change)` stores it, and `file` is the document with the pending preview applied.
- `EnvironmentEditsLease` is an `EnvironmentLease` that carries the `EnvironmentEdits` of its document, and `ready`, which settles once the document has synced, for `EnvironmentLink<EnvironmentEditsLease>`.
- `<jolly-environment-panel>` (`EnvironmentPanel`) is the section form; setting its `edits` property binds it. Its `sections` attribute, a space-separated list of section names such as `"fog toneMapping glow"`, limits the form to those sections, always shown in file order; unknown names are ignored and leaving it out shows every section. It sets no padding or scrolling, so its host decides both.
- `ENVIRONMENT_CAPABILITY_TABLE` turns the room's grants into the `settings` capability `EnvironmentEdits` checks.

## 🚀 Running the editor

`page/` is the editor the studio opens for `environment` assets.

```bash
$ pnpm install
$ pnpm --filter @jolly-pixel/editor.environment dev
$ pnpm --filter @jolly-pixel/editor.environment build:page
```

The dev server seeds `environments/default.environment.json` under `assets/`; delete that directory to seed it again.

`window.environmentEditor.edits` exposes the current file from the console.

## 🧪 Tests and checks

```bash
$ pnpm --filter @jolly-pixel/editor.environment test
$ pnpm --filter @jolly-pixel/editor.environment typecheck
$ pnpm --filter @jolly-pixel/editor.environment lint
```

## License

MIT
