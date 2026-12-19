// Import Third-party Dependencies
import {
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import {
  ROOM_NAME,
  cursorPatch,
  strokeCommand
} from "./_fixtures.ts";
import {
  decodeFrame,
  encodeFrame
} from "../src/protocol/frame/Frame.ts";

// CONSTANTS
const kLargePoints = 2048;
const kObjects = 500;
const kAttachmentBytes = 64 * 1024;

const suite = defineSuite("network / Frame", (bench) => {
  const payloads = {
    presence: cursorPatch(1),
    "32-int command": strokeCommand(0),
    [`${kLargePoints}-int command`]: strokeCommand(0, 1, "author", kLargePoints),
    [`${kObjects} objects`]: Array.from({ length: kObjects }, (_, index) => {
      return {
        position: { x: index, y: 0, z: index },
        block: "stone"
      };
    }),
    "64 KB bytes": { heights: new Uint8Array(kAttachmentBytes) }
  };

  const sink: unknown[] = [];
  for (const [name, payload] of Object.entries(payloads)) {
    const envelope = {
      room: ROOM_NAME,
      kind: "message",
      payload
    };
    const frame = encodeFrame(envelope);

    bench
      .add(`encode ${name}`, () => {
        sink[0] = encodeFrame(envelope);
      })
      .add(`decode ${name}`, () => {
        sink[0] = decodeFrame(frame);
      });
  }

  return () => {
    sink.length = 0;
  };
});

export default suite;

if (import.meta.main) {
  await runSuites([suite]);
}
