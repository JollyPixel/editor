// Import Third-party Dependencies
import {
  PeerFollow,
  PeerMirror
} from "@jolly-pixel/editor.host";
import type { Room } from "@jolly-pixel/network/client";
import type { PixelArtCanvas } from "@jolly-pixel/pixel-draw.renderer";
import * as z from "zod/mini";

// CONSTANTS
const kShareDelayMs = 50;
const kTextureChangeEvent = "texture-change";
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

export interface ViewMirrorOptions {
  room: Room;
  panel: MirroredPanel;
}

export class ViewMirror {
  #panel: MirroredPanel;
  #mirror: PeerMirror<PixelArtViewState>;
  #canvas: MirroredCanvas | null = null;
  #notify: (() => void) | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #releaseMirror: () => void;

  constructor(
    options: ViewMirrorOptions
  ) {
    const { room, panel } = options;
    this.#panel = panel;
    panel.addEventListener(kTextureChangeEvent, this.#watchCanvas);
    this.#watchCanvas();
    this.#mirror = new PeerMirror<PixelArtViewState>({
      room,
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
        const canvas = this.#frame(state);
        if (canvas !== null && state !== null) {
          this.#useMode(canvas, state.mode);
        }
      },
      release: (own) => {
        const canvas = this.#panel.canvasManager;
        if (canvas !== null && own !== null) {
          this.#useMode(canvas, own.mode);
        }
      }
    });
    this.#releaseMirror = PeerFollow.page.mirror();
  }

  share(): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    this.#notify?.();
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
    this.#panel.removeEventListener(kTextureChangeEvent, this.#watchCanvas);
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
      if (!held) {
        return null;
      }

      this.#panel.activeTextureId = state.texture;
    }

    const canvas = this.#panel.canvasManager;
    if (canvas !== null) {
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
      return;
    }

    this.#canvas?.viewEvents.off("changed", this.#onViewChanged);
    this.#canvas = canvas;
    canvas?.viewEvents.on("changed", this.#onViewChanged);
    this.share();
  };

  readonly #onViewChanged = (): void => {
    this.#timer ??= setTimeout(() => this.share(), kShareDelayMs);
  };
}
