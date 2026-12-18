// Import Internal Dependencies
import type { InteractionMode } from "./modes/InteractionMode.ts";
import type {
  InputActions,
  PointerPosition
} from "./InputActions.ts";
import type { BrushColorSlot } from "../tools/Brush.ts";
import type {
  Mode,
  RotationDirection,
  Vec2
} from "../types.ts";

// CONSTANTS
const kNoModes: ReadonlySet<Mode> = new Set();
const kReadOnlyFallbackMode: Mode = "move";

export interface InteractionRouterOptions {
  modes: InteractionMode[];
  defaultMode: Mode;
  setCursor: (cursor: string) => void;
  onModeChange?: (mode: Mode, previousMode: Mode) => void;
}

export type ExternalCursorMoveListener = (pos: Vec2 | null) => void;

export class InteractionRouter implements InputActions {
  #modes: Map<Mode, InteractionMode>;
  #pixelWritingModes: ReadonlySet<Mode>;
  #active: InteractionMode;
  #displaced: InteractionMode | null = null;
  #pixelsReadOnly = false;
  #setCursor: (cursor: string) => void;
  #onModeChange?: (mode: Mode, previousMode: Mode) => void;
  #textureCursor: Vec2 | null = null;
  #hoverPosition: Vec2 | null = null;
  #panHeld = false;
  #lineHeld = false;
  #snapBypassHeld = false;
  #pickHeld = false;
  #isPanning = false;
  onExternalCursorMove: ExternalCursorMoveListener | undefined;

  constructor(
    options: InteractionRouterOptions
  ) {
    this.#modes = new Map(
      options.modes.map((mode) => [mode.id, mode])
    );
    this.#pixelWritingModes = new Set(
      options.modes
        .filter((mode) => mode.writesPixels)
        .map((mode) => mode.id)
    );

    const active = this.#modes.get(options.defaultMode);
    if (!active) {
      throw new Error(`Unknown default mode: "${options.defaultMode}"`);
    }

    this.#active = active;
    this.#setCursor = options.setCursor;
    this.#onModeChange = options.onModeChange;
    active.onEnter();
  }

  get mode(): Mode {
    return this.#active.id;
  }

  set mode(
    next: Mode
  ) {
    if (
      next === this.#active.id ||
      this.unavailableModes.has(next)
    ) {
      return;
    }

    const mode = this.#requireMode(next);
    this.#displaced = null;
    this.#activate(mode);
  }

  get unavailableModes(): ReadonlySet<Mode> {
    return this.#pixelsReadOnly ? this.#pixelWritingModes : kNoModes;
  }

  get pixelsReadOnly(): boolean {
    return this.#pixelsReadOnly;
  }

  set pixelsReadOnly(
    readOnly: boolean
  ) {
    if (readOnly === this.#pixelsReadOnly) {
      return;
    }

    this.#pixelsReadOnly = readOnly;
    if (this.unavailableModes.has(this.#active.id)) {
      this.#displaced = this.#active;
      this.#activate(this.#requireMode(kReadOnlyFallbackMode));
    }
    else if (
      this.#displaced !== null &&
      !this.unavailableModes.has(this.#displaced.id)
    ) {
      const displaced = this.#displaced;
      this.#displaced = null;
      this.#activate(displaced);
    }
  }

  get textureCursor(): Vec2 | null {
    return this.#textureCursor ? { ...this.#textureCursor } : null;
  }

  get pansOnPrimary(): boolean {
    return this.#panHeld || this.#active.pansOnPrimary;
  }

  get edgePans(): boolean {
    return this.#active.edgePans;
  }

  get panHeld(): boolean {
    return this.#panHeld;
  }

  set panHeld(
    held: boolean
  ) {
    if (held === this.#panHeld) {
      return;
    }

    this.#navigate(() => {
      this.#panHeld = held;
    });
    this.#syncCursor();
  }

  get lineHeld(): boolean {
    return this.#lineHeld;
  }

  set lineHeld(
    held: boolean
  ) {
    if (held === this.#lineHeld) {
      return;
    }

    this.#lineHeld = held;
    this.#active.onLineHeldChange(held);
  }

  get snapBypassHeld(): boolean {
    return this.#snapBypassHeld;
  }

  set snapBypassHeld(
    held: boolean
  ) {
    if (held === this.#snapBypassHeld) {
      return;
    }

    this.#snapBypassHeld = held;
    this.#active.onSnapBypassHeldChange(held);
  }

  get pickHeld(): boolean {
    return this.#pickHeld;
  }

  set pickHeld(
    held: boolean
  ) {
    if (held === this.#pickHeld) {
      return;
    }

    this.#pickHeld = held;
    this.#active.onPickHeldChange(held);
  }

  onPointerDown(
    slot: BrushColorSlot,
    position: PointerPosition,
    ctrlKey: boolean
  ): boolean {
    const tracked = this.#active.onPointerDown(
      slot,
      position,
      ctrlKey
    );
    this.#syncCursor();

    return tracked;
  }

  onPointerMove(
    slot: BrushColorSlot,
    position: PointerPosition
  ): void {
    this.#active.onPointerMove(slot, position);
  }

  onPointerUp(
    slot: BrushColorSlot
  ): void {
    this.#active.onPointerUp(slot);
    this.#syncCursor();
  }

  onCtrlWheel(
    delta: number
  ): boolean {
    if (this.#panHeld) {
      return false;
    }

    return this.#active.onCtrlWheel(delta);
  }

  onPanStart(): void {
    this.#navigate(() => {
      this.#isPanning = true;
    });
    this.#syncCursor();
  }

  onPanEnd(): void {
    this.#navigate(() => {
      this.#isPanning = false;
    });
    this.#syncCursor();
  }

  onHover(
    position: PointerPosition | null
  ): void {
    this.#hoverPosition = position ? { ...position.canvas } : null;
    if (!this.#isNavigating()) {
      this.#active.onHover(this.#hoverPosition);
    }
    this.#syncCursor();

    const textureCursor = position?.boundedTexture ?? null;
    this.#textureCursor = textureCursor;
    this.#active.onCursorMove(textureCursor);
    this.onExternalCursorMove?.(textureCursor);
  }

  onMouseUp(): void {
    this.#active.onMouseUp();
  }

  onBlur(): void {
    this.#navigate(() => {
      this.#panHeld = false;
    });
    this.#active.onBlur();
    this.lineHeld = false;
    this.snapBypassHeld = false;
    this.pickHeld = false;
    this.#syncCursor();
  }

  selectAll(): boolean {
    const handled = this.#active.onSelectAll();
    if (handled) {
      this.#syncCursor();
    }

    return handled;
  }

  delete(): boolean {
    return this.#active.onDelete();
  }

  rotate(
    direction: RotationDirection
  ): boolean {
    return this.#active.onRotate(direction);
  }

  flipHorizontal(): boolean {
    return this.#active.onFlipHorizontal();
  }

  flipVertical(): boolean {
    return this.#active.onFlipVertical();
  }

  #requireMode(
    id: Mode
  ): InteractionMode {
    const mode = this.#modes.get(id);
    if (!mode) {
      throw new Error(`Unknown mode: "${id}"`);
    }

    return mode;
  }

  #activate(
    mode: InteractionMode
  ): void {
    const previous = this.#active;
    previous.onExit();
    this.#active = mode;
    mode.onEnter();
    this.#handInputTo(mode);
    this.#syncCursor();
    this.#onModeChange?.(mode.id, previous.id);
  }

  #handInputTo(
    mode: InteractionMode
  ): void {
    mode.onCursorMove(this.#textureCursor);
    mode.onHover(this.#isNavigating() ? null : this.#hoverPosition);
    mode.onSnapBypassHeldChange(this.#snapBypassHeld);
    mode.onPickHeldChange(this.#pickHeld);
  }

  #isNavigating(): boolean {
    return this.#panHeld || this.#isPanning;
  }

  #navigate(
    change: () => void
  ): void {
    const wasNavigating = this.#isNavigating();
    change();

    const navigating = this.#isNavigating();
    if (
      navigating === wasNavigating ||
      this.#hoverPosition === null
    ) {
      return;
    }

    this.#active.onHover(navigating ? null : this.#hoverPosition);
  }

  #cursor(): string {
    if (this.#isPanning) {
      return "grabbing";
    }

    return this.#panHeld ? "grab" : this.#active.cursor();
  }

  #syncCursor(): void {
    this.#setCursor(this.#cursor());
  }
}
