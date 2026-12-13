// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CanvasSprite } from "#src/common/texture/CanvasSprite.ts";

// CONSTANTS
const kWidth = 200;
const kHeight = 50;
const kWorldWidth = 4;

class FittedSprite extends CanvasSprite {
  #contentWidth: number | null;

  constructor(
    contentWidth: number | null
  ) {
    super({
      width: kWidth,
      height: kHeight,
      worldWidth: kWorldWidth,
      renderOrder: 0
    });

    this.#contentWidth = contentWidth;
    this.redraw();
  }

  get canvas(): HTMLCanvasElement {
    const { map } = this.material;
    assert.ok(map);

    return map.image as HTMLCanvasElement;
  }

  set contentWidth(
    contentWidth: number
  ) {
    this.#contentWidth = contentWidth;
    this.redraw();
  }

  protected override fitContent(
    context: CanvasRenderingContext2D,
    maxWidth: number
  ): number {
    return this.#contentWidth ?? super.fitContent(context, maxWidth);
  }

  protected override paint(): void {
    return void 0;
  }
}

describe("fitContent", () => {
  test("keeps the full canvas width by default", () => {
    const sprite = new FittedSprite(null);

    assert.strictEqual(sprite.canvas.width, kWidth);
    assert.strictEqual(sprite.scale.x, kWorldWidth);
    assert.strictEqual(sprite.scale.y, 1);
  });

  test("narrows the canvas and the sprite to the content, keeping the height", () => {
    const sprite = new FittedSprite(49.2);

    assert.strictEqual(sprite.canvas.width, 50);
    assert.strictEqual(sprite.scale.x, 1);
    assert.strictEqual(sprite.scale.y, 1);
  });

  test("never grows past the canvas width", () => {
    const sprite = new FittedSprite(kWidth * 3);

    assert.strictEqual(sprite.canvas.width, kWidth);
    assert.strictEqual(sprite.scale.x, kWorldWidth);
  });

  test("reallocates the texture only when the width changes", () => {
    const sprite = new FittedSprite(100);
    const { map } = sprite.material;
    assert.ok(map);
    let disposals = 0;
    map.addEventListener("dispose", () => {
      disposals++;
    });

    sprite.contentWidth = 100;
    assert.strictEqual(disposals, 0);

    sprite.contentWidth = 150;
    assert.strictEqual(disposals, 1);
  });
});
