// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";
import type { PixelArtCanvas } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { ColorController } from "../../../src/color/ColorController.ts";
import type { PaletteRampSpace } from "../../../src/color/PaletteState.ts";
import type { ColorChangeDetail } from "../../../src/color/ColorSwatch.ts";
import type { TextureSetEvents } from "../../../src/textures/TextureSet.ts";
import { FakeCanvas } from "../../fixtures/canvas.ts";
import { createHost } from "../../fixtures/host.ts";

export function color(
  hex: string,
  opacity = 1
): ColorChangeDetail {
  return {
    hex,
    opacity
  };
}

export class ColorSession {
  readonly host = createHost();
  readonly events = new Emitter<TextureSetEvents>();
  readonly messages: string[] = [];
  readonly canvas = new FakeCanvas();
  readonly document = this.canvas.document;
  readonly controller: ColorController;
  active: PixelArtCanvas | null = this.canvas.asCanvas();
  space: PaletteRampSpace = "oklab";

  constructor() {
    this.canvas.brush.secondary.opacity = 0.5;
    this.controller = new ColorController(
      this.host,
      () => this.active,
      this.events,
      {
        notify: (message) => this.messages.push(message),
        rampSpace: () => this.space
      }
    );
  }

  static docked(): ColorSession {
    const session = new ColorSession();
    session.host.connect();
    session.controller.docked = true;

    return session;
  }

  get colors(): ColorChangeDetail[] {
    return [this.controller.foreground, this.controller.background];
  }

  activate(
    canvas: PixelArtCanvas
  ): void {
    this.active = canvas;
    this.events.emit("active-change");
  }
}
