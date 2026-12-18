// Import Internal Dependencies
import {
  StrokeMode,
  type StrokeModeOptions
} from "./StrokeMode.ts";
import type { PointerPosition } from "../InputActions.ts";
import type { BrushColorSlot } from "../../tools/Brush.ts";
import type { BrushEngine } from "../../tools/BrushEngine.ts";
import type {
  BrushHighlightView
} from "../../rendering/overlays/BrushHighlight.ts";

export type PaintModeOptions = Omit<StrokeModeOptions, "id" | "erase">;

export class PaintMode extends StrokeMode {
  #engine: BrushEngine;
  #highlight: BrushHighlightView;
  #pickHeld = false;

  constructor(
    options: PaintModeOptions
  ) {
    super({
      ...options,
      id: "paint",
      erase: false
    });
    this.#engine = options.engine;
    this.#highlight = options.highlight;
  }

  onExit(): void {
    super.onExit();
    this.#engine.pickArmed = false;
  }

  highlightSize(): number {
    return this.#picking ? 1 : super.highlightSize();
  }

  onPointerDown(
    slot: BrushColorSlot,
    position: PointerPosition,
    ctrlKey: boolean
  ): boolean {
    const { x, y } = position.texture;
    if (this.#picking) {
      this.#engine.pick(x, y, slot);

      return false;
    }
    if (ctrlKey && slot === "secondary") {
      this.#engine.pick(x, y);

      return false;
    }

    return super.onPointerDown(slot, position, ctrlKey);
  }

  onPickHeldChange(
    held: boolean
  ): void {
    this.#pickHeld = held;
    this.#highlight.refresh();
  }

  get #picking(): boolean {
    return this.#pickHeld || this.#engine.pickArmed;
  }
}
