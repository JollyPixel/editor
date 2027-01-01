// Import Third-party Dependencies
import {
  PeerFollow,
  PeerMirror
} from "@jolly-pixel/ui/network";
import type { Room } from "@jolly-pixel/network/client";
import type { PixelArtCanvas } from "@jolly-pixel/pixel-draw.renderer";
import * as z from "zod/mini";

// CONSTANTS
const kShareDelayMs = 50;
const kCanvasChangeEvent = "canvas-change";
const kViewSchema = z.nullable(z.object({
  texture: z.string(),
  center: z.object({
    x: z.number(),
    y: z.number()
  }),
  zoom: z.number().check(z.positive()),
  mode: z.enum(["paint", "erase", "move", "fill", "select", "uv"])
}));

export type PixelArtViewState = z.output<typeof kViewSchema>;

export type MirroredCanvas = Pick<
  PixelArtCanvas,
  "framing" | "mode" | "unavailableModes" | "viewEvents"
>;

export interface MirroredTexture {
  readonly id: string;
  readonly canvas: MirroredCanvas;
  readonly disabled?: boolean;
}

export interface MirroredPanel extends Pick<
  HTMLElement,
  "addEventListener" | "removeEventListener"
> {
  readonly canvasManager: MirroredCanvas | null;
  readonly textures: readonly MirroredTexture[];
  activeTextureId: string | null;
}

export interface PixelArtViewMirrorOptions {
  room: Room;
  panel: MirroredPanel;
  embedded?: boolean;
}

export class PixelArtViewMirror {
  readonly #embedded: boolean;
  #following: PixelArtViewState = null;
  #applying = false;
  readonly #frames = new Map<MirroredCanvas, MirroredCanvas["framing"]>();
  #panel: MirroredPanel;
  #mirror: PeerMirror<PixelArtViewState>;
  #canvas: MirroredCanvas | null = null;
  #notify: (() => void) | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #releaseMirror: () => void;

  constructor(
    options: PixelArtViewMirrorOptions
  ) {
    const { room, panel } = options;
    this.#panel = panel;
    this.#embedded = options.embedded ?? false;
    panel.addEventListener(kCanvasChangeEvent, this.#watchCanvas);
    this.#watchCanvas();
    this.#mirror = new PeerMirror<PixelArtViewState>({
      room,
      key: this.#embedded ? "texture-view" : "mirror",
      decode: kViewSchema,
      local: {
        read: () => this.#read(),
        subscribe: (listener) => {
          this.#notify = listener;

          return () => {
            this.#notify = null;
          };
        }
      },
      adopt: (state) => {
        this.#following = state;
        this.#apply(state);
      },
      release: (own) => {
        this.#following = null;
        for (const { canvas } of this.#panel.textures) {
          const framing = this.#frames.get(canvas);
          if (framing !== undefined) {
            canvas.framing = framing;
          }
        }
        this.#frames.clear();
        this.#apply(own);
        this.share();
      }
    });
    this.#releaseMirror = PeerFollow.page.mirror();
  }

  share(): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    if (!this.#applying && this.#following === null) {
      this.#notify?.();
    }
  }

  showPeer(
    clientId: string
  ): void {
    this.#frame(this.#mirror.shared(clientId) ?? null);
  }

  dispose(): void {
    this.#releaseMirror();
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    this.#panel.removeEventListener(kCanvasChangeEvent, this.#watchCanvas);
    this.#canvas?.viewEvents.off("changed", this.#onViewChanged);
    this.#canvas = null;
    this.#mirror.dispose();
  }

  #read(): PixelArtViewState {
    const canvas = this.#panel.canvasManager;
    const texture = this.#panel.activeTextureId;
    if (canvas === null || texture === null) {
      return null;
    }

    const { center, zoom } = canvas.framing;

    return {
      texture,
      center,
      zoom,
      mode: canvas.mode
    };
  }

  #apply(
    state: PixelArtViewState
  ): void {
    if (this.#applying || state === null) {
      return;
    }

    this.#applying = true;
    try {
      const canvas = this.#frame(state);
      if (canvas !== null && !this.#embedded) {
        this.#useMode(canvas, state.mode);
      }
    }
    finally {
      this.#applying = false;
    }
  }

  #frame(
    state: PixelArtViewState
  ): MirroredCanvas | null {
    if (state === null) {
      return null;
    }
    if (state.texture !== this.#panel.activeTextureId) {
      const held = this.#panel.textures.some(
        (texture) => texture.id === state.texture && texture.disabled !== true
      );
      if (this.#embedded || !held) {
        return null;
      }

      this.#panel.activeTextureId = state.texture;
    }

    const canvas = this.#panel.canvasManager;
    if (canvas !== null) {
      if (this.#following !== null && !this.#frames.has(canvas)) {
        this.#frames.set(canvas, canvas.framing);
      }
      canvas.framing = {
        center: state.center,
        zoom: state.zoom
      };
    }

    return canvas;
  }

  #useMode(
    canvas: MirroredCanvas,
    mode: MirroredCanvas["mode"]
  ): void {
    if (canvas.mode !== mode && !canvas.unavailableModes.has(mode)) {
      canvas.mode = mode;
    }
  }

  readonly #watchCanvas = (): void => {
    const canvas = this.#panel.canvasManager;
    if (canvas === this.#canvas) {
      this.#apply(this.#following);

      return;
    }

    this.#canvas?.viewEvents.off("changed", this.#onViewChanged);
    this.#canvas = canvas;
    canvas?.viewEvents.on("changed", this.#onViewChanged);
    this.#apply(this.#following);
    this.share();
  };

  readonly #onViewChanged = (): void => {
    if (this.#following !== null) {
      this.#apply(this.#following);

      return;
    }
    this.#timer ??= setTimeout(() => this.share(), kShareDelayMs);
  };
}
