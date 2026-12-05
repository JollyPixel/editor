
# Getting Started: Hello World with JollyPixel

## Prerequisites

- Node.js v24 or higher
- [Vite](https://vite.dev/)

## 1. Project Setup

Create a new directory and initialize your project:

```bash
mkdir my-jolly-game
cd my-jolly-game
npm init -y
npm i @jolly-pixel/ecs @jolly-pixel/backend.three three
npm i -D @types/three typescript vite
```

Set `"type": "module"` in `package.json` and add a `"dev": "vite"` script.

## 2. Vite Configuration

The runtime needs no Vite plugin, so the project needs no `vite.config.ts`.
The [web platform guide](./platforms/web.md#optional-source-plugins) lists the
plugins to add for GLSL, WebAssembly or type checks in the dev server.

## 3. HTML Entry Point

Create `index.html` in your project root:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>JollyPixel Hello World</title>
  <link rel="stylesheet" href="./main.css">
  <link rel="icon" type="image/x-icon" href="/favicon.ico" />
</head>
<body>
  <canvas tabindex="-1"></canvas>
  <script type="module" src="./src/main.ts"></script>
</body>
</html>
```

## 4. TypeScript Entry Point

Create `src/main.ts`:

```ts
import { Runtime } from "@jolly-pixel/backend.three";

const runtime = await Runtime.create("canvas", {
  includePerformanceStats: true
});

// Add actors and components, for example:
// runtime.world.createActor("Player").addComponent(...);

runtime.load().catch(console.error);
```

## 5. Run Your Game

Start the dev server:

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173): a blank canvas means the
runtime is running.

## 6. Next Steps

- Add actors and components: see the [README](../../README.md).
- Browse the [games](https://github.com/JollyPixel/games) repository for
  complete examples.
