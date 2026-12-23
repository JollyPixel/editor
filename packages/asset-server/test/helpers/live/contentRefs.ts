// Import Node.js Dependencies
import type { TestContext } from "node:test";

// Import Third-party Dependencies
import {
  Client,
  LoopbackTransport,
  type Room
} from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  binaryAssetKind,
  binaryCommands,
  type AssetKindHandler,
  type BinaryAssetState,
  type ContentRef,
  type ContentRefs
} from "#src/index.ts";
import { bytes } from "../bytes.ts";
import {
  roomHarness,
  type RoomHarness
} from "./roomHarness.ts";

// CONSTANTS
export const LARGE_CONTENT = bytes("large content ".repeat(64));

export function blobHandler(
  compress = false
): AssetKindHandler<BinaryAssetState> {
  return {
    ...binaryAssetKind,
    kind: "blob",
    extensions: {
      ".blob": "application/octet-stream"
    },
    commands: binaryCommands("blob.command", {
      compress,
      refAbove: 4
    })
  };
}

export interface BlobRoom extends RoomHarness {
  lastContent(clientId: string): unknown;
  lastRef(clientId: string): ContentRef;
}

export async function blobRoom(
  contentRefs: ContentRefs | undefined,
  data: Uint8Array = LARGE_CONTENT,
  compress = false
): Promise<BlobRoom> {
  const harness = await roomHarness({
    extraHandlers: [blobHandler(compress)],
    contentRefs,
    asset: {
      kind: "blob",
      path: "a.blob",
      data
    }
  });
  function lastContent(
    clientId: string
  ): unknown {
    const messages = harness.payloads(clientId) as { type: string; data?: unknown; }[];

    return messages.findLast(({ type }) => type === "snapshot")?.data;
  }

  return Object.assign(harness, {
    lastContent,
    lastRef: (clientId: string) => lastContent(clientId) as ContentRef
  });
}

export interface JoinedRoom extends Disposable {
  readonly room: Room;
  readonly snapshot: Promise<ContentRef>;
}

export function joinOverLoopback(
  harness: RoomHarness,
  roomName = harness.room
): JoinedRoom {
  const transport = new LoopbackTransport({ server: harness.server });
  const client = new Client({
    socket: () => transport.connect()
  });
  const room = client.room(roomName);
  const snapshot = Promise.withResolvers<ContentRef>();
  room.on("message", (message) => {
    const { type, data } = message as { type: string; data: ContentRef; };
    if (type === "snapshot") {
      snapshot.resolve(data);
    }
  });
  room.join();

  return {
    room,
    snapshot: snapshot.promise,
    [Symbol.dispose]() {
      client.destroy();
    }
  };
}

export function fetchFrom(
  t: TestContext,
  origin: string
): void {
  const realFetch = globalThis.fetch;
  t.mock.method(
    globalThis,
    "fetch",
    (input: string, init?: RequestInit) => realFetch(new URL(input, origin), init)
  );
}
