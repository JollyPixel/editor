# Assets

A [scene](systems/scene.md) declares the assets it needs. They are loaded before
it starts, and components read them synchronously. The asset types, such as
models and textures, come from the backend.

## Declaring scene assets

Create references from stable IDs and asset types, then pass them to the
scene constructor:

```ts
import {
  AssetReference,
  AssetType,
  type AssetReferenceGroup
} from "@jolly-pixel/asset";
import {
  ActorComponent,
  Systems
} from "@jolly-pixel/ecs";

const LevelType = new AssetType<LevelData>("level");

class LevelBehavior extends ActorComponent {
  static readonly assets = {
    level: new AssetReference("level.castle", LevelType)
  } satisfies AssetReferenceGroup;

  override awake(): void {
    const level = this.resolveAsset(LevelBehavior.assets.level);
    // Use the loaded value synchronously.
  }
}

class BattleScene extends Systems.Scene {
  constructor() {
    super("battle", {
      assets: [LevelBehavior.assets]
    });
  }
}
```

`assets` accepts references and groups of references.

## Reading a loaded asset

`ActorComponent.resolveAsset(reference)` reads the loaded value synchronously.
A value not loaded yet throws `AssetNotReadyError`; it never starts a load.

Catalogs, references and handles come from `@jolly-pixel/asset`.
