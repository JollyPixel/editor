// Import Internal Dependencies
import { InteractionMode } from "./InteractionMode.ts";
import type { PointerPosition } from "../InputActions.ts";
import type { BrushColorSlot } from "../../tools/Brush.ts";
import type { BrushTool } from "../../tools/BrushEngine.ts";
import type { FillEngine } from "../../tools/FillEngine.ts";
import type {
  BrushHighlightView
} from "../../rendering/overlays/BrushHighlight.ts";
import type {
  Mode,
  Vec2
} from "../../types.ts";

export interface FillModeOptions {
  picker: Pick<BrushTool, "pick">;
  fill: FillEngine;
  highlight: BrushHighlightView;
}

export class FillMode extends InteractionMode {
  readonly id: Mode = "fill";
  readonly writesPixels = true;

  #picker: Pick<BrushTool, "pick">;
  #fill: FillEngine;
  #highlight: BrushHighlightView;
  #pickHeld = false;

  constructor(
    options: FillModeOptions
  ) {
    super();
    this.#picker = options.picker;
    this.#fill = options.fill;
    this.#highlight = options.highlight;
  }

  onExit(): void {
    this.#highlight.hide();
  }

  onPointerDown(
    slot: BrushColorSlot,
    position: PointerPosition
  ): boolean {
    const { x, y } = position.texture;
    if (this.#pickHeld) {
      this.#picker.pick(x, y, slot);
    }
    else {
      this.#fill.run(x, y, slot);
    }

    return false;
  }

  onPickHeldChange(
    held: boolean
  ): void {
    this.#pickHeld = held;
  }

  onHover(
    position: Vec2 | null
  ): void {
    this.#highlight.update(
      position?.x ?? null,
      position?.y ?? null,
      () => 1
    );
  }
}
