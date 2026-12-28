# Assets

A game lists its files in a catalog, refers to them by id, and declares the
ones each scene needs. They are loaded before the scene starts.

## Catalog

Place `assets.json` in the `public/` folder of the project:

```json
{
  "version": 1,
  "assets": [
    {
      "id": "knight",
      "kind": "model",
      "path": "models/knight.glb"
    }
  ]
}
```

```ts
import { Runtime } from "@jolly-pixel/backend.three";

const runtime = await Runtime.create("canvas", {
  assets: {
    catalog: new URL("assets.json", document.baseURI)
  }
});
```

`catalog` takes a URL, a string or an `AssetCatalog`. `Runtime.create()`
rejects when the catalog cannot be fetched or parsed.

## Using an asset

Create a reference from the id and the asset type, declare it on the scene,
then hand it to a component:

```ts
import { AssetReference } from "@jolly-pixel/asset";
import { Systems } from "@jolly-pixel/ecs";
import { ModelAssetType, ModelRenderer } from "@jolly-pixel/backend.three";

const knight = new AssetReference("knight", ModelAssetType);

class BattleScene extends Systems.Scene {
  constructor() {
    super("battle", {
      assets: [knight]
    });
  }

  override awake(): void {
    this.world.createActor("knight")
      .addComponent(ModelRenderer, { asset: knight });
  }
}
```

To load an asset while the game runs:

```ts
const model = await world.assetCoordinator.load(knight);
```

## Built-in types

- `ModelAssetType` (`model`): OBJ, FBX, glTF and GLB.
- `TEXTURE_ASSET` (`texture`): images, and [KTX2](#ktx2-textures).
- `SoundAssetType` (`sound`): the audio formats the browser decodes.
- `FontAssetType` (`font`): three.js typeface JSON.
- `SceneFileAssetType` (`scene`): a scene file, as JSON.

An `.obj` model without materials uses the image of the same name beside it,
such as `Sphere.png` for `Sphere.obj`.

## KTX2 textures

Copy `basis_transcoder.js` and `basis_transcoder.wasm` from
`three/examples/jsm/libs/basis/` to a served folder, and give its URL:

```ts
import { Runtime } from "@jolly-pixel/backend.three";

const runtime = await Runtime.create("canvas", {
  assets: {
    catalog: new URL("assets.json", document.baseURI),
    ktx2: { transcoderPath: "/basis/" }
  }
});
```

Without `ktx2`, loading a `.ktx2` texture rejects.

## Custom loaders

Register a loader to support another kind of asset. The catalog records use
the name given to the `AssetType` as their `kind`.

```ts
import {
  AssetType,
  type AssetLoader,
  type AssetRecord
} from "@jolly-pixel/asset";
import { Runtime } from "@jolly-pixel/backend.three";

interface TileMap {
  width: number;
  height: number;
}

const TileMapType = new AssetType<TileMap>("tile-map");

class TileMapLoader implements AssetLoader<TileMap> {
  async load(record: AssetRecord): Promise<TileMap> {
    const response = await fetch(record.path.toString());

    return response.json();
  }
}

const runtime = await Runtime.create("canvas", {
  assets: {
    catalog: new URL("assets.json", document.baseURI),
    loaders: [
      {
        type: TileMapType,
        create: () => new TileMapLoader()
      }
    ]
  }
});
```

`create` receives the `THREE.LoadingManager` of the runtime, for loaders built
on three.js. Registering a kind twice makes `Runtime.create()` reject.
