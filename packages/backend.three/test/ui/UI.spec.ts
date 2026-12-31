// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  UILayout,
  UINode,
  UIRenderer,
  UISprite,
  UIText,
  type UINodeOptions
} from "../../src/ui/index.ts";
import { countDisposals } from "../helpers/countDisposals.ts";
import { createTestWorld } from "../helpers/scene/testWorld.ts";

function createUIWorld() {
  const parent = document.createElement("div");
  const canvas = document.createElement("canvas");
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 320, 180);
  parent.append(canvas);
  const pressed = new Set<string>();
  const released = new Set<string>();
  const renderer = Object.assign(new Emitter<Record<string, () => void>>(), {
    canvas,
    addRenderComponent: mock.fn(),
    removeRenderComponent: mock.fn()
  });

  return {
    parent,
    pressed,
    released,
    ...createTestWorld({
      renderer,
      time: { unscaledElapsed: 0 },
      input: {
        screen: { bounds: { left: -10, right: 10, top: 5, bottom: -5 } },
        mouse: {
          worldPosition: { x: 0, y: 0 },
          wasJustPressed: (button: string) => pressed.has(button),
          wasJustReleased: (button: string) => released.has(button)
        }
      }
    })
  };
}

describe("UI.UILayout", () => {
  test("should place an element from its anchor, pivot and offset", () => {
    const bounds = { left: -10, right: 10, top: 5, bottom: -5 };
    const size = { width: 4, height: 2 };
    for (const [options, position] of [
      [{ anchor: { x: "right", y: "top" }, offset: { x: -1, y: -1 } }, { x: 7, y: 3 }],
      [{ pivot: { x: 0, y: 1 } }, { x: 2, y: -1 }],
      [{ anchor: { x: "left", y: "bottom" } }, { x: -8, y: -4 }]
    ] as [UINodeOptions, THREE.Vector2Like][]) {
      assert.deepStrictEqual(new UILayout({ size, ...options }).position(bounds), position);
    }
  });
});

describe("UI.UINode", () => {
  test("should follow the screen bounds until destroyed", () => {
    const world = createUIWorld();
    const actor = world.createActor("hud");
    const node = actor.addComponentAndGet(UINode, { anchor: { x: "left" } });
    const { position } = actor.node.object3D;
    assert.strictEqual(position.x, -10);
    world.input.screen.bounds.left = -20;
    world.renderer.emit("resize");
    assert.strictEqual(position.x, -20);

    actor.removeComponent(node);
    world.sceneManager.endFrame();
    world.input.screen.bounds.left = -30;
    world.renderer.emit("resize");
    assert.strictEqual(position.x, -20);
  });
});

describe("UI.UISprite", () => {
  test("should report the pointer and restyle while it is over the sprite", () => {
    const world = createUIWorld();
    const { input, time, pressed, released } = world;
    const sprite = world.createActor("button").addComponentAndGet(UISprite, {
      size: { width: 4, height: 2 },
      style: { color: 0xff0000, opacity: 0.5 },
      styleOnHover: { color: 0x00ff00 }
    });
    const { material, geometry } = sprite.mesh;
    const events: string[] = [];
    for (const name of [
      "pointerEntered",
      "pointerExited",
      "pointerPressed",
      "pointerReleased",
      "clicked",
      "doubleClicked",
      "rightClicked"
    ] as const) {
      sprite[name].connect(() => events.push(name));
    }
    function step(
      button?: string,
      elapsed = 0
    ): string[] {
      if (button) {
        pressed.add(button);
        sprite.update();
        pressed.clear();
        released.add(button);
      }
      time.unscaledElapsed += elapsed;
      sprite.update();
      released.clear();

      return events.splice(0);
    }

    assert.deepStrictEqual(step(), ["pointerEntered"]);
    assert.deepStrictEqual([material.color.getHex(), material.opacity], [0x00ff00, 0.5]);
    const click = ["pointerPressed", "pointerReleased", "clicked"];
    assert.deepStrictEqual(step("left"), click);
    assert.deepStrictEqual(step("left", 1), click);
    assert.deepStrictEqual(step("left", 0.1), [...click, "doubleClicked"]);
    assert.deepStrictEqual(step("left", 0.1), click);
    assert.deepStrictEqual(step("right"), ["rightClicked"]);

    input.mouse.worldPosition.x = 3;
    assert.deepStrictEqual(step("left"), ["pointerExited"]);
    assert.strictEqual(material.color.getHex(), 0xff0000);
    const disposals = [countDisposals(material), countDisposals(geometry)];
    sprite.actor.removeComponent(sprite);
    sprite.actor.world.sceneManager.endFrame();
    assert.deepStrictEqual(disposals.map((count) => count()), [1, 1]);
  });
});

describe("UI.UIText", () => {
  test("should change its text and only the given styles until destroyed", () => {
    const node = createUIWorld().createActor("label").addComponentAndGet(UINode);
    const text = new UIText(node, { textContent: "Play", style: { color: "red" } });
    const { object3D } = node.actor.node;
    text.text = "Pause";
    text.restyle({ fontSize: "20px" });

    const { style, textContent } = text.element;
    assert.deepStrictEqual(
      [text.text, textContent, style.color, style.fontSize],
      ["Pause", "Pause", "red", "20px"]
    );
    assert.strictEqual(object3D.children.length, 1);
    text.destroy();
    assert.strictEqual(object3D.children.length, 0);
  });
});

describe("UI.UIRenderer", () => {
  test("should draw the texts over the canvas until destroyed", () => {
    const { parent, renderer, sceneManager, createActor, ...world } = createUIWorld();
    const context = { ...world, renderer, sceneManager, createActor };
    const component = context.createActor("ui").addComponentAndGet(UIRenderer);
    context.createActor("label").addComponentAndGet(UISprite, {
      text: { textContent: "Play", style: { color: "red" } }
    });
    const overlay = parent.lastElementChild as HTMLElement;
    const [registered] = renderer.addRenderComponent.mock.calls[0].arguments;
    sceneManager.graph.scene.updateMatrixWorld();
    renderer.emit("draw");
    renderer.emit("resize");

    assert.partialDeepStrictEqual(registered, { label: "ui (UIRenderer)", overlay: true, depth: 10 });
    assert.strictEqual(registered.threeCamera, component.camera);
    assert.deepStrictEqual([overlay.style.width, overlay.style.height], ["320px", "180px"]);
    assert.strictEqual(overlay.textContent, "Play");
    assert.strictEqual((overlay.firstElementChild as HTMLElement).style.color, "red");
    component.actor.removeComponent(component);
    component.actor.world.sceneManager.endFrame();
    assert.deepStrictEqual(renderer.removeRenderComponent.mock.calls[0].arguments, [registered]);
    assert.strictEqual(parent.contains(overlay), false);
  });
});
