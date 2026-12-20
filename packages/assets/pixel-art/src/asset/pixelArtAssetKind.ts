// Import Third-party Dependencies
import {
  arbitrated,
  InvalidAssetFileError,
  JSON_CONTENT_TYPE,
  kindOptionMeta,
  PASS_THROUGH_BUILD,
  type AssetKindHandler,
  type AssetKindPackage,
  type AssetPreview
} from "@jolly-pixel/asset-server";
import {
  decodePixelArtFile,
  deserializePixelDocument,
  encodePixelArtFile,
  encodePngPixels,
  InvalidPixelArtFileError,
  PixelBuffer,
  PixelDocumentState,
  serializePixelDocument,
  type PixelArtFile,
  type Vec2
} from "@jolly-pixel/pixel-draw.renderer";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  PIXEL_ART_ASSET,
  PIXEL_ART_COMMAND,
  PIXEL_ART_EXTENSION,
  PIXEL_ART_KIND,
  pixelArtContentFromPng
} from "./pixelArt.ts";
import { applyPixelCommand } from "../network/arbiter/PixelCommandApplier.ts";
import {
  encodePixelSnapshot,
  pixelWireSnapshot
} from "../network/protocol/PixelSnapshotCodec.ts";
import {
  pixelCommandProtocol,
  pixelSnapshotSchema,
  sizeSchema
} from "../network/protocol/PixelCommand.schema.ts";
import { upcastPixelCommand } from "../network/protocol/upcastPixelCommand.ts";
import { PIXEL_COMMAND_RULES } from "../network/arbiter/PixelCommandRules.ts";
import { correctPixelCommand } from "../network/arbiter/PixelCorrection.ts";
import type { PixelWireCommand } from "../network/protocol/types.ts";

// CONSTANTS
const kChannels = 4;
const kDefaultSize: Vec2 = {
  x: 32,
  y: 32
};
const kOptionsSchema = z.strictObject({
  defaultSize: z.optional(
    sizeSchema.check(kindOptionMeta({ default: kDefaultSize }))
  )
});

export class PixelArtState {
  readonly document: PixelDocumentState;

  constructor(
    size: Vec2
  ) {
    this.document = new PixelDocumentState({
      buffer: new PixelBuffer({
        size
      })
    });
  }

  toJSON(): PixelArtFile {
    return serializePixelDocument(this.document);
  }

  load(
    file: PixelArtFile
  ): void {
    deserializePixelDocument(
      file,
      this.document
    );
  }

  clear(): void {
    const size = this.document.buffer.size();

    this.document.load({
      size,
      pixels: new Uint8ClampedArray(size.x * size.y * 4)
    });
  }

  async toPng(): Promise<Uint8Array> {
    const { buffer } = this.document;
    const png = await encodePngPixels(
      buffer.pixels(),
      buffer.size()
    );

    return png.data;
  }
}

export interface PixelArtAssetKindOptions {
  defaultSize?: Vec2;
}

export function pixelArtAssetKind(
  options: PixelArtAssetKindOptions = {}
): AssetKindHandler<PixelArtState, PixelWireCommand> {
  const { defaultSize = kDefaultSize } = options;

  return {
    kind: PIXEL_ART_KIND,
    extensions: {
      [PIXEL_ART_EXTENSION]: JSON_CONTENT_TYPE
    },
    build: PASS_THROUGH_BUILD,
    conversions: {
      ".png": async(png) => {
        return {
          content: await pixelArtContentFromPng(png)
        };
      }
    },

    create(): PixelArtState {
      return new PixelArtState(defaultSize);
    },

    load(
      state: PixelArtState,
      content: Uint8Array
    ): void {
      try {
        state.load(
          decodePixelArtFile(content)
        );
      }
      catch (error) {
        if (error instanceof InvalidPixelArtFileError) {
          throw new InvalidAssetFileError(
            PIXEL_ART_KIND,
            "content is not a valid pixel-art file",
            { cause: error }
          );
        }

        throw error;
      }
    },

    clear(
      state: PixelArtState
    ): void {
      state.clear();
    },

    serialize(
      state: PixelArtState
    ): Promise<Uint8Array> {
      return Promise.resolve(
        encodePixelArtFile(state.toJSON())
      );
    },

    async preview(
      state: PixelArtState
    ): Promise<AssetPreview> {
      return {
        type: "image/png",
        bytes: await state.toPng()
      };
    },

    summarizeChange(
      before: PixelArtState,
      after: PixelArtState
    ): string | null {
      const from = before.document.buffer.size();
      const to = after.document.buffer.size();
      if (from.x !== to.x || from.y !== to.y) {
        return `resized from ${from.x}×${from.y} to ${to.x}×${to.y}`;
      }

      const left = before.document.buffer.pixels();
      const right = after.document.buffer.pixels();
      let changed = 0;
      for (let offset = 0; offset < right.length; offset += kChannels) {
        if (
          left[offset] !== right[offset] ||
          left[offset + 1] !== right[offset + 1] ||
          left[offset + 2] !== right[offset + 2] ||
          left[offset + 3] !== right[offset + 3]
        ) {
          changed++;
        }
      }

      if (changed === 0) {
        return null;
      }

      return changed === 1 ? "1 pixel changed" : `${changed} pixels changed`;
    },

    commands: {
      eventType: PIXEL_ART_COMMAND,
      protocol: pixelCommandProtocol,
      upcast: upcastPixelCommand,

      apply(state, command) {
        applyPixelCommand(
          state.document,
          command
        );
      },

      live({ state }) {
        return {
          snapshotSchema: pixelSnapshotSchema,
          compressSnapshot: true,
          compressCommands: true,
          snapshot: () => pixelWireSnapshot(state.document),
          encodeSnapshot: () => encodePixelSnapshot(state.document),
          ...arbitrated(state.document, PIXEL_COMMAND_RULES),
          correct: (command, admitted) => correctPixelCommand(
            state.document.buffer,
            command,
            admitted
          )
        };
      }
    }
  };
}

export const ASSET_KINDS: AssetKindPackage<PixelArtAssetKindOptions> = {
  descriptors: [PIXEL_ART_ASSET],
  optionsSchema: kOptionsSchema,
  handlers: (options) => [pixelArtAssetKind(options)]
};
