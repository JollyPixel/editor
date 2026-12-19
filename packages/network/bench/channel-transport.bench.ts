// Import Third-party Dependencies
import {
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import {
  ROOM_NAME,
  BenchSocket,
  strokeCommand
} from "./_fixtures.ts";
import { encodeFrame } from "../src/protocol/frame/Frame.ts";
import type {
  ChannelPort,
  ChannelPortListener
} from "../src/transport/channel/ChannelPort.ts";
import { CHANNEL_TRANSPORT_TAG } from "../src/transport/channel/ChannelMessage.ts";
import { ChannelTransportHost } from "../src/transport/channel/ChannelTransportHost.ts";

// CONSTANTS
const kHost = "host";
const kSocket = "socket";

class BenchPort implements ChannelPort {
  posted = 0;
  #listeners = new Set<ChannelPortListener>();

  postMessage(): void {
    this.posted++;
  }

  addEventListener(
    _type: "message",
    listener: ChannelPortListener
  ): void {
    this.#listeners.add(listener);
  }

  removeEventListener(
    _type: "message",
    listener: ChannelPortListener
  ): void {
    this.#listeners.delete(listener);
  }

  deliver(
    data: unknown
  ): void {
    for (const listener of this.#listeners) {
      listener({ data });
    }
  }
}

const suite = defineSuite("network / ChannelTransportHost", (bench) => {
  const port = new BenchPort();
  const relayed = new BenchSocket();
  const host = new ChannelTransportHost({
    id: kHost,
    port,
    open: () => relayed
  });
  port.deliver({
    tag: CHANNEL_TRANSPORT_TAG,
    host: kHost,
    socket: kSocket,
    type: "connect",
    dedicated: false
  });

  const frame = encodeFrame({
    room: ROOM_NAME,
    kind: "message",
    payload: strokeCommand(0)
  });
  const addressed = {
    tag: CHANNEL_TRANSPORT_TAG,
    host: kHost,
    socket: kSocket,
    type: "send",
    data: frame
  };
  const foreign = {
    ...addressed,
    host: "another-host"
  };
  const event = {
    tag: CHANNEL_TRANSPORT_TAG,
    host: kHost,
    socket: kSocket,
    type: "event",
    event: "message",
    data: { data: frame }
  };

  bench
    .add("relay a client frame", () => {
      port.deliver(addressed);
    })
    .add("ignore a frame for another host", () => {
      port.deliver(foreign);
    })
    .add("ignore a host event", () => {
      port.deliver(event);
    })
    .add("post a server frame", () => {
      relayed.deliver(frame as string);
    });

  return () => {
    host.close();
    if (relayed.sent === 0 || port.posted === 0) {
      throw new Error("no frame crossed the host");
    }
  };
});

export default suite;

if (import.meta.main) {
  await runSuites([suite]);
}
