// Import Internal Dependencies
import {
  STUDIO_REQUEST_ASK,
  STUDIO_REQUEST_REPLIED,
  type StudioRequestMessage,
  type StudioTargets
} from "../golem/studioRequest.ts";
import type { StudioRequestResponder } from "../golem/StudioRequestResponder.ts";

// CONSTANTS
const kProbeId = "published";

export async function publishStudioTargets(
  responder: StudioRequestResponder,
  targets: StudioTargets
): Promise<void> {
  const { room } = responder;
  const published = Promise.withResolvers<void>();
  function onMessage(
    message: StudioRequestMessage
  ): void {
    if (message.type === STUDIO_REQUEST_REPLIED && message.requestId === kProbeId) {
      published.resolve();
    }
  }
  room.on("message", onMessage);
  responder.publishTargets(targets);
  room.send({
    type: STUDIO_REQUEST_ASK,
    requestId: kProbeId,
    body: {
      action: "capture",
      target: { kind: "play" },
      frames: 1
    }
  });
  try {
    await published.promise;
  }
  finally {
    room.off("message", onMessage);
  }
}
