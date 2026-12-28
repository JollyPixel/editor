# UISprite

A [UINode](./ui-node.md) drawn as a colored rectangle or an image, that reacts
to the pointer. Use it for buttons, panels and icons.

```ts
import { UISprite } from "@jolly-pixel/backend.three";

const button = world.createActor("play", { parent: hud })
  .addComponentAndGet(UISprite, {
    size: { width: 180, height: 50 },
    style: { color: 0x0077ff },
    styleOnHover: { color: 0x0099ff },
    text: {
      textContent: "Play",
      style: { fontSize: "20px" }
    }
  });

button.clicked.connect(() => console.log("Play!"));
```

## Options

Every [UINode option](./ui-node.md#options), plus:

```ts
interface UISpriteOptions extends UINodeOptions {
  style?: UISpriteStyle;
  styleOnHover?: UISpriteStyle;
  text?: UITextOptions; // a fixed label
}

interface UISpriteStyle {
  color?: THREE.ColorRepresentation; // 0xffffff
  map?: THREE.Texture; // none
  opacity?: number; // 1
}
```

For a label that changes, see [UIText](./ui-renderer.md#uitext).

## Signals

```ts
interface UISprite {
  readonly clicked: SignalEvent;
  readonly doubleClicked: SignalEvent; // two clicks within 0.3 s
  readonly rightClicked: SignalEvent;
  readonly pointerEntered: SignalEvent;
  readonly pointerExited: SignalEvent;
  readonly pointerPressed: SignalEvent; // left button down
  readonly pointerReleased: SignalEvent; // left button up, after a press
}
```

## Properties

```ts
interface UISprite {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
}
```

## Methods

### isPointerOver(): boolean

Tells whether the pointer is over the sprite.
