# Loaders

Asset loaders that import the build of a script or shader asset in the page.
The code runs with the rights of the viewer, as a game would.

```ts
import { SCRIPT_MODULE_ASSET } from "@jolly-pixel/ecs";
import { ShaderAssetType } from "@jolly-pixel/backend.three";
import {
  ScriptModuleLoader,
  ShaderModuleLoader
} from "@jolly-pixel/scripting/three";

const loaders = [
  { type: SCRIPT_MODULE_ASSET, create: (manager) => new ScriptModuleLoader(manager) },
  { type: ShaderAssetType, create: (manager) => new ShaderModuleLoader(manager) }
];
```

## ScriptModuleLoader

```ts
class ScriptModuleLoader implements AssetLoader<ScriptModule> {
  constructor(manager: THREE.LoadingManager);
  load(record: AssetRecord): Promise<ScriptModule>;
}
```

Imports the URL the manager's URL modifier gives the asset path, with the
browser's own `import()`. The build is not linked: its imports resolve
through the import map of the page.

### Import map

The page must map each import a script may make:

- each module [`SCRIPT_IMPORTS`](../ScriptImportPolicy.md) allows to a module
  that re-exports the game's own copy, so a script extends the same `Behavior`
  class the game runs and finds the same `RigidBody`;
- each script, under every form a `./` or `../` import may name it, to the
  URL the URL modifier gives its path. For `player.ts`, the forms are
  `player`, `player.ts` and `player.js`. A script whose path is the exact
  form wins over another script's derived form.

Scripts must be served in their project folder layout under a common
directory, because a relative import resolves against the URL its script was
fetched from. Every script that imports another gets the same URL, so a
script is evaluated once, and scripts may import each other.

An import the map does not name fails to load, with the browser's message.

## ShaderModuleLoader

```ts
class ShaderModuleLoader implements AssetLoader<ShaderModule> {
  constructor(manager: THREE.LoadingManager);
  load(record: AssetRecord): Promise<ShaderModule>;
}
```

Fetches the build at the asset path and loads it as a
[`ShaderModule`](./ShaderModule.md). A shader may import `three`,
`three/webgpu` and `three/tsl` only.

## loadScript(source: string, name: string): Promise\<ScriptModule\>

```ts
import { loadScript } from "@jolly-pixel/scripting/three";

const module = await loadScript(source, "scripts/moving-platform.ts");
```

Builds a script source with `buildScript` and imports it in the page, for an
editor that runs scripts without a game build or an import map. Each import
[`SCRIPT_IMPORTS`](../ScriptImportPolicy.md) allows is linked to the copy the
page itself loaded, so behaviors extend the page's `Behavior` class. `name`
names the module in stack traces.

Rejects with `ScriptImportError` when the script imports another script, which
this loader does not resolve, or a module scripts may not import. Rejects with
`SourceError` when the script fails to compile or throws while it is
evaluated.
