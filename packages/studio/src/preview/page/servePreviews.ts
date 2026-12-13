// Import Third-party Dependencies
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import {
  parsePreviewRequest,
  type PreviewReply,
  type PreviewView
} from "../protocol.ts";

export interface PreviewRenderer {
  render(
    assetId: string,
    size: number,
    views: readonly PreviewView[]
  ): Promise<Uint8Array<ArrayBuffer>[]>;
}

export function servePreviews(
  port: MessagePort,
  renderer: Promise<PreviewRenderer>
): void {
  let chain = Promise.resolve();
  port.addEventListener("message", (event) => {
    const request = parsePreviewRequest(event.data);
    if (request !== undefined) {
      chain = chain.then(() => reply(
        port,
        request.id,
        renderer.then((ready) => ready.render(request.assetId, request.size, request.views))
      ));
    }
  });
  port.start();
}

async function reply(
  port: MessagePort,
  id: number,
  rendering: Promise<Uint8Array<ArrayBuffer>[]>
): Promise<void> {
  let message: PreviewReply;
  let transfer: ArrayBuffer[] = [];
  try {
    const images = await rendering;
    message = {
      type: "rendered",
      id,
      images
    };
    transfer = images.map((image) => image.buffer);
  }
  catch (error) {
    message = {
      type: "failed",
      id,
      reason: errorMessage(error)
    };
  }
  port.postMessage(message, transfer);
}
