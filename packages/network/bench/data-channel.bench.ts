// Import Third-party Dependencies
import {
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import {
  ROOM_NAME,
  createSnapshot,
  strokeCommand
} from "./_fixtures.ts";
import { encodeFrame } from "../src/protocol/frame/Frame.ts";
import {
  DataChannelPort,
  type DataChannelLike,
  type DataChannelState
} from "../src/transport/channel/DataChannelPort.ts";
import { CHANNEL_TRANSPORT_TAG } from "../src/transport/channel/ChannelMessage.ts";

// CONSTANTS
const kLargeBytes = 256 * 1024;

class LinkedChannel implements DataChannelLike {
  readonly readyState: DataChannelState = "open";
  readonly bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  binaryType: BinaryType = "arraybuffer";
  peer: LinkedChannel | null = null;
  receive: ((event: { data: unknown; }) => void) | null = null;

  send(
    data: Uint8Array<ArrayBuffer>
  ): void {
    this.peer?.receive?.({ data });
  }

  close(): void {
    this.peer = null;
  }

  addEventListener(
    type: "message" | "open" | "close" | "bufferedamountlow",
    listener: (event: { data: unknown; }) => void
  ): void {
    if (type === "message") {
      this.receive = listener;
    }
  }
}

const suite = defineSuite("network / DataChannelPort", (bench) => {
  const local = new LinkedChannel();
  const remote = new LinkedChannel();
  local.peer = remote;
  const sender = new DataChannelPort(local);
  const receiver = new DataChannelPort(remote);
  let received = 0;
  receiver.addEventListener("message", () => {
    received++;
  });
  receiver.start();

  const payloads = {
    "32-int command": strokeCommand(0),
    "256 KB text": createSnapshot(kLargeBytes),
    "256 KB bytes": { content: new Uint8Array(kLargeBytes) }
  };
  for (const [name, payload] of Object.entries(payloads)) {
    const message = {
      tag: CHANNEL_TRANSPORT_TAG,
      host: "host",
      socket: "socket",
      type: "send",
      data: encodeFrame({
        room: ROOM_NAME,
        kind: "message",
        payload
      })
    };

    bench.add(`post then receive ${name}`, () => {
      sender.postMessage(message);
    });
  }

  return () => {
    sender.close();
    receiver.close();
    if (received === 0) {
      throw new Error("no message crossed the channel");
    }
  };
});

export default suite;

if (import.meta.main) {
  await runSuites([suite]);
}
