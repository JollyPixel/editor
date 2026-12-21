// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { CanvasSprite } from "../../common/texture/CanvasSprite.ts";
import { fitText } from "../../common/texture/fitText.ts";

// CONSTANTS
const kLabelMaxCanvasWidth = 768;
const kLabelCanvasHeight = 96;
const kLabelMaxWorldWidth = 4;
const kRenderOrder = 10;
const kFont = "700 56px sans-serif";
const kPaddingX = 16;
const kDefaultColor = "#ffffff";
const kOutlineColor = "rgba(10, 12, 16, 0.95)";
const kOutlineWidth = 9;

export interface AreaBoxLabelOptions {
  displayName: string;
  color?: THREE.ColorRepresentation;
}

export class AreaBoxLabel extends CanvasSprite {
  #displayName: string;
  #color: THREE.ColorRepresentation;
  #fittedName = "";

  constructor(
    options: AreaBoxLabelOptions
  ) {
    const { displayName, color = kDefaultColor } = options;

    super({
      width: kLabelMaxCanvasWidth,
      height: kLabelCanvasHeight,
      worldWidth: kLabelMaxWorldWidth,
      renderOrder: kRenderOrder
    });

    this.#displayName = displayName;
    this.#color = color;
    this.redraw();
  }

  get displayName(): string {
    return this.#displayName;
  }

  set displayName(
    displayName: string
  ) {
    if (displayName === this.#displayName) {
      return;
    }

    this.#displayName = displayName;
    this.redraw();
  }

  get color(): THREE.ColorRepresentation {
    return this.#color;
  }

  set color(
    color: THREE.ColorRepresentation
  ) {
    this.#color = color;
    this.redraw();
  }

  protected override fitContent(
    context: CanvasRenderingContext2D,
    maxWidth: number
  ): number {
    context.font = kFont;
    this.#fittedName = fitText(context, this.#displayName, maxWidth - (2 * kPaddingX));

    return context.measureText(this.#fittedName).width + (2 * kPaddingX);
  }

  protected override paint(
    context: CanvasRenderingContext2D,
    width: number,
    height: number
  ): void {
    context.font = kFont;
    context.textAlign = "center";
    context.textBaseline = "middle";

    context.shadowColor = "rgba(0, 0, 0, 0.85)";
    context.shadowBlur = 8;
    context.shadowOffsetX = 0;
    context.shadowOffsetY = 1;
    context.lineJoin = "round";
    context.lineWidth = kOutlineWidth;
    context.strokeStyle = kOutlineColor;
    context.strokeText(this.#fittedName, width / 2, height / 2);

    context.shadowColor = "transparent";
    context.fillStyle = new THREE.Color(this.#color).getStyle();
    context.fillText(this.#fittedName, width / 2, height / 2);
  }
}
