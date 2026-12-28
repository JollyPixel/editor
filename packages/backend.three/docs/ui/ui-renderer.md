# UIRenderer

Draws the in-game UI over the 3D scene: buttons, labels and bars placed
against the edges of the screen. Add one per world, and make the UI elements
its children.

```ts
import {
  UINode,
  UIRenderer,
  UISprite,
  UIText
} from "@jolly-pixel/backend.three";

const hud = world.createActor("hud")
  .addComponent(UIRenderer);

const scoreNode = world.createActor("score", { parent: hud })
  .addComponentAndGet(UINode, {
    anchor: { x: "right", y: "top" },
    offset: { x: -16, y: -16 },
    size: { width: 120, height: 32 }
  });
const score = new UIText(scoreNode, { textContent: "Score: 0" });

const start = world.createActor("start", { parent: hud })
  .addComponentAndGet(UISprite, {
    anchor: { x: "left", y: "bottom" },
    offset: { x: 16, y: 16 },
    size: { width: 200, height: 60 },
    style: { color: 0x0077ff },
    text: { textContent: "Start" }
  });

start.clicked.connect(() => {
  score.text = "Score: 100";
});
```

- [UINode](./ui-node.md) places an element on the screen.
- [UISprite](./ui-sprite.md) adds a rectangle or image, with clicks and hover.
- [UIText](#uitext) adds a label.

## Options

```ts
interface UIRendererOptions {
  near?: number; // 0.1
  far?: number; // 2000
  zIndex?: number; // 10, position of the UI camera along Z
}
```

## UIText

An HTML label attached to a [UINode](./ui-node.md), centered on it. Create one
yourself, as above, when its text changes: the `text` option of a
[UISprite](./ui-sprite.md) is fixed.

```ts
class UIText {
  constructor(node: UINode, options?: UITextOptions);

  text: string;

  restyle(style: UITextStyle): void;
  destroy(): void;
}

interface UITextOptions {
  textContent?: string; // ""
  style?: UITextStyle;
  zOffset?: number; // 0.1, distance in front of the node
}
```

`UITextStyle` takes CSS values for `color`, `fontSize`, `fontFamily`,
`fontWeight`, `textAlign`, `lineHeight`, `letterSpacing`, `textTransform`,
`textShadow`, `padding`, `backgroundColor`, `borderRadius`, `opacity` and
`whiteSpace`. The default is white 14px Arial.

Destroying a node does not remove a label you created: call `destroy()`.

## Keeping the UI out of the 3D view

UI elements are part of the scene, one unit per pixel around the origin, so a
3D camera can see them from afar. Give them a layer of their own to hide them:

```ts
import { LayerMask } from "@jolly-pixel/ecs";

const kUI = 1;

for (const actor of [hud, scoreNode.actor, start.actor]) {
  actor.layers = LayerMask.from([kUI]);
}
mainCamera.configure({
  cullingMask: LayerMask.ALL.without(kUI)
});
```
