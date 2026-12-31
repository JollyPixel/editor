# Getting started: Hello World

A first scene: one camera, two lights and a cube. You need
Node.js 24 or later.

## 1. Create the project

```bash
mkdir my-jolly-game
cd my-jolly-game
npm init -y
npm i @jolly-pixel/ecs @jolly-pixel/backend.three three
npm i -D @types/three typescript vite
```

In `package.json`, set `"type": "module"` and add the scripts:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "vite build"
  }
}
```

The runtime needs no Vite plugin.

## 2. Add the page

Create `index.html`. The `tabindex` lets the canvas take keyboard focus.

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Hello World</title>
  <style>
    html, body { height: 100%; margin: 0; overflow: hidden; }
    canvas { display: block; }
  </style>
</head>
<body>
  <canvas tabindex="-1"></canvas>
  <script type="module" src="./src/main.ts"></script>
</body>
</html>
```

## 3. Write the scene

Create `src/main.ts`:

```ts
import { Systems } from "@jolly-pixel/ecs";
import {
  Camera3DControls,
  CameraComponent,
  LightComponent,
  MeshRenderer,
  Runtime
} from "@jolly-pixel/backend.three";

class HelloScene extends Systems.Scene {
  constructor() {
    super("hello");
  }

  override awake(): void {
    const camera = this.world.createActor("camera")
      .addComponent(CameraComponent)
      .addComponent(Camera3DControls);
    camera.transform.local.position = { x: 2, y: 2, z: 4 };
    camera.transform.lookAt({ x: 0, y: 0, z: 0 });

    const sun = this.world.createActor("sun")
      .addComponent(LightComponent, { intensity: 2 });
    sun.transform.lookAt({ x: -1, y: -2, z: -1 });

    this.world.createActor("sky")
      .addComponent(LightComponent, { kind: "ambient" });

    this.world.createActor("cube")
      .addComponent(MeshRenderer, {
        material: { color: "#ff8800" }
      });
  }
}

const runtime = await Runtime.create("canvas");

await runtime.load({
  scene: new HelloScene()
});
```

## 4. Run it

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). You should see an orange
cube. Move with WASD, and hold the middle mouse button to look around.

## Publish on the web

`npm run build` writes the game to `dist/`. Files in `public/`, such as the
[asset catalog](../assets.md#catalog) and the models it lists, are copied as
they are.

## Publish on desktop

The same build runs in Electron. Set a relative base in `vite.config.ts`, so
URLs resolve from the built page:

```ts
import { defineConfig } from "vite";

export default defineConfig({
  base: "./"
});
```

Then load the page from the Electron main process:

```js
import path from "node:path";
import { app, BrowserWindow } from "electron";

await app.whenReady();

const window = new BrowserWindow({ width: 1280, height: 720 });
await window.loadFile(path.join(import.meta.dirname, "../dist/index.html"));
```

The runtime needs neither Node.js integration nor a preload script.

## Next steps

- [Assets](../assets.md): load models, sounds, textures and fonts.
- [Mesh](../components/mesh-renderer.md), [model](../components/model-renderer.md)
  and [sprite](../components/sprite-renderer.md) renderers.
- [Audio](../audio/audio.md) and [in-game UI](../ui/ui-renderer.md).
