// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import {
  CATALOG_APPLIED,
  CATALOG_CHANGED,
  CATALOG_SNAPSHOT,
  CatalogClient,
  type CatalogApplied,
  type CatalogChange,
  type CatalogCommand,
  type CatalogMessage
} from "#src/client/index.ts";

type CatalogSnapshot = Extract<CatalogMessage, { type: typeof CATALOG_SNAPSHOT; }>;
type DistributiveOmit<TValue, TKey extends PropertyKey> = TValue extends unknown ?
  Omit<TValue, TKey> :
  never;

export const PIXELART_RECORD = {
  id: "a1",
  kind: "pixelart",
  path: "textures/a.pixelart"
};

export class FakeCatalogRoom extends FakeRoom<CatalogCommand, CatalogMessage> {
  snapshot(
    overrides: Partial<CatalogSnapshot> = {}
  ): void {
    this.receive({
      type: CATALOG_SNAPSHOT,
      manifest: {
        version: 1,
        assets: [PIXELART_RECORD]
      },
      folders: [],
      ...overrides
    });
  }

  change(
    ...changes: CatalogChange[]
  ): void {
    this.receive({
      type: CATALOG_CHANGED,
      changes
    });
  }

  applied(
    index: number,
    reply: DistributiveOmit<CatalogApplied, "type" | "requestId">
  ): void {
    const applied = {
      type: CATALOG_APPLIED,
      requestId: this.sent[index].requestId,
      ...reply
    };
    this.receive(applied as unknown as CatalogMessage);
  }

  sentWithoutIds(): DistributiveOmit<CatalogCommand, "requestId">[] {
    return this.sent.map(({ requestId, ...command }) => command);
  }
}

export function connectedCatalog(): {
  room: FakeCatalogRoom;
  client: CatalogClient;
} {
  const room = new FakeCatalogRoom();
  const client = new CatalogClient(room);
  room.snapshot();

  return {
    room,
    client
  };
}
