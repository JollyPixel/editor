// Import Third-party Dependencies
import {
  bootStandalone,
  PageAppearance
} from "@jolly-pixel/editor.host";
import "@jolly-pixel/ui/elements/presence-stack";
import "@jolly-pixel/ui/elements/scope";

// Import Internal Dependencies
import "#src/index.ts";
import { PixelArtEditor } from "./boot/PixelArtEditor.ts";
import { PixelArtFeatures } from "./boot/PixelArtFeatures.ts";

declare global {
  interface Window {
    pixelArtEditor?: PixelArtEditor;
  }
}

const playground = import.meta.env.PIXEL_ART_PLAYGROUND;
const features = playground ?
  PixelArtFeatures.playground.withQuery() :
  PixelArtFeatures.editor;
if (features.appearance !== null) {
  new PageAppearance().apply(features.appearance);
}

const editor = PixelArtEditor.definition({
  features,
  loadPreview: playground && features.preview ?
    async() => (await import("./preview/PreviewPane.ts")).PreviewPane :
    null
});

void bootStandalone(editor, {
  dev: import.meta.env.DEV,
  debugHandle: "pixelArtEditor",
  forceOffline: import.meta.env.MODE === "static",
  offline: async() => {
    const [
      { createPixelArtSeed },
      { default: createHandlers }
    ] = await Promise.all([
      import("./boot/pixelArtProject.ts"),
      import("virtual:jolly-pixel/handlers")
    ]);

    return {
      seed: createPixelArtSeed(),
      handlers: createHandlers()
    };
  }
});
