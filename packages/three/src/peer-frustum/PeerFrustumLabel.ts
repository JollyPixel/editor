// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { CanvasSprite } from "../common/texture/CanvasSprite.ts";
import { fitText } from "../common/texture/fitText.ts";

// CONSTANTS
const kLabelMaxCanvasWidth = 768;
const kLabelCanvasHeight = 96;
const kLabelMaxWorldWidth = 3.2;
const kLabelOffsetY = 0.45;
const kRenderOrder = 1;
const kFont = "700 60px sans-serif";
const kBoxPaddingX = 28;
const kBoxRadius = 14;
const kTextPaddingX = 12;
const kDotRadius = 16;
const kDotGap = 10;
const kDotOutline = 4;
const kDarkInk = "#141414";
const kLightInk = "#ffffff";
const kLuminanceWeights = THREE.ColorManagement.getLuminanceCoefficients(
  new THREE.Vector3()
);
const kDarkInkLuminance = relativeLuminance(new THREE.Color(kDarkInk));
const kLightInkLuminance = relativeLuminance(new THREE.Color(kLightInk));

export interface PeerFrustumLabelOptions {
  /**
   * Display name for the connected peer.
   */
  displayName: string;
  /**
   * Text color, or the chip color when `showNameBox` is set.
   */
  color: THREE.ColorRepresentation;
  /**
   * Draw the name on a chip filled with `color`.
   * @default false
   */
  showNameBox?: boolean;
}

export class PeerFrustumLabel extends CanvasSprite {
  #displayName: string;
  #color: THREE.ColorRepresentation;
  #showNameBox: boolean;
  #watcherColors: THREE.ColorRepresentation[] = [];
  #fittedName = "";

  constructor(
    options: PeerFrustumLabelOptions
  ) {
    const {
      displayName,
      color,
      showNameBox = false
    } = options;

    super({
      width: kLabelMaxCanvasWidth,
      height: kLabelCanvasHeight,
      worldWidth: kLabelMaxWorldWidth,
      renderOrder: kRenderOrder
    });

    this.#displayName = displayName;
    this.#color = color;
    this.#showNameBox = showNameBox;
    this.position.set(
      0,
      kLabelOffsetY,
      0
    );

    this.redraw();
  }

  get displayName(): string {
    return this.#displayName;
  }

  set displayName(
    displayName: string
  ) {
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

  get opacity(): number {
    return this.material.opacity;
  }

  set opacity(
    opacity: number
  ) {
    this.material.opacity = Math.min(1, Math.max(0, opacity));
  }

  get showNameBox(): boolean {
    return this.#showNameBox;
  }

  set showNameBox(
    showNameBox: boolean
  ) {
    this.#showNameBox = showNameBox;
    this.redraw();
  }

  get watcherColors(): THREE.ColorRepresentation[] {
    return [...this.#watcherColors];
  }

  set watcherColors(
    colors: Iterable<THREE.ColorRepresentation>
  ) {
    this.#watcherColors = [...colors];
    this.redraw();
  }

  protected override fitContent(
    context: CanvasRenderingContext2D,
    maxWidth: number
  ): number {
    const padding = 2 * (this.#showNameBox ? kBoxPaddingX : kTextPaddingX) + this.#dotsWidth();

    context.font = kFont;
    this.#fittedName = fitText(context, this.#displayName, maxWidth - padding);

    return context.measureText(this.#fittedName).width + padding;
  }

  protected override paint(
    context: CanvasRenderingContext2D,
    width: number,
    height: number
  ): void {
    const color = new THREE.Color(this.#color);

    if (this.#showNameBox) {
      context.fillStyle = color.getStyle();
      context.beginPath();
      context.roundRect(0, 0, width, height, kBoxRadius);
      context.fill();

      const luminance = relativeLuminance(color);
      const darkContrast = contrastRatio(luminance, kDarkInkLuminance);
      const lightContrast = contrastRatio(luminance, kLightInkLuminance);
      context.fillStyle = darkContrast >= lightContrast ? kDarkInk : kLightInk;
    }
    else {
      context.shadowColor = "rgba(0, 0, 0, 0.9)";
      context.shadowBlur = 6;
      context.shadowOffsetX = 0;
      context.shadowOffsetY = 2;

      context.fillStyle = color.getStyle();
    }

    context.font = kFont;
    context.textAlign = "center";
    context.textBaseline = "middle";
    const dotsWidth = this.#dotsWidth();
    context.fillText(this.#fittedName, (width - dotsWidth) / 2, height / 2);

    context.shadowColor = "transparent";

    const edge = this.#showNameBox ? kBoxPaddingX : kTextPaddingX;
    const first = width - edge - dotsWidth + kDotGap + kDotRadius;
    context.lineWidth = kDotOutline;
    context.strokeStyle = kLightInk;
    for (const [index, watcher] of this.#watcherColors.entries()) {
      context.fillStyle = new THREE.Color(watcher).getStyle();
      context.beginPath();
      context.arc(
        first + index * (2 * kDotRadius + kDotGap),
        height / 2,
        kDotRadius,
        0,
        2 * Math.PI
      );
      context.fill();
      context.stroke();
    }
  }

  #dotsWidth(): number {
    return this.#watcherColors.length * (2 * kDotRadius + kDotGap);
  }
}

function relativeLuminance(
  color: THREE.Color
): number {
  return new THREE.Vector3(color.r, color.g, color.b).dot(kLuminanceWeights);
}

function contrastRatio(
  luminance: number,
  otherLuminance: number
): number {
  return (Math.max(luminance, otherLuminance) + 0.05) /
    (Math.min(luminance, otherLuminance) + 0.05);
}
