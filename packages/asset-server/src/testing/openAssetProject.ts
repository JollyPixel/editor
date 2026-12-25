// Import Third-party Dependencies
import { AssetRoom } from "@jolly-pixel/asset";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";
import * as EventStore from "@jolly-pixel/event-store";
import {
  decodeFrame,
  Server
} from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  createAssetBackend,
  type AssetBackend,
  type AssetBackendOptions
} from "../createAssetBackend.ts";
import { UnknownAssetError } from "../storage/writer/index.ts";

export interface OpenAssetProjectOptions extends Omit<
  AssetBackendOptions,
  "source" | "eventStore"
> {
  /**
   * Project files, by path.
   * @default {}
   */
  readonly files?: Readonly<Record<string, Uint8Array>>;
}

export interface AssetProjectClient {
  readonly received: unknown[];

  send(
    payload: unknown
  ): Promise<void>;
}

export interface OpenedAssetProject extends AsyncDisposable {
  readonly backend: AssetBackend;
  readonly source: MemoryAssetSource;

  events(
    assetId: string,
    eventType?: string
  ): Promise<EventStore.Event[]>;

  join(
    clientId: string,
    assetId: string
  ): Promise<AssetProjectClient>;
}

export async function openAssetProject(
  options: OpenAssetProjectOptions
): Promise<OpenedAssetProject> {
  const { files = {}, ...tuning } = options;
  await using stack = new AsyncDisposableStack();
  const source = new MemoryAssetSource(Object.entries(files));
  const eventStore = stack.use(EventStore.persistence.memory());
  const backend = stack.use(await createAssetBackend({
    reconcile: { watch: false },
    ...tuning,
    source,
    eventStore
  }));
  const server = new Server();
  stack.defer(() => server.close());
  backend.attach(server);
  const opened = stack.move();

  return {
    backend,
    source,
    async events(assetId, eventType) {
      const events = await eventStore.reader.list(assetId);

      return eventType === undefined ?
        events :
        events.filter((event) => event.eventType === eventType);
    },
    async join(clientId, assetId) {
      const record = backend.catalog.snapshot().assets
        .find(({ id }) => id === assetId);
      if (record === undefined) {
        throw new UnknownAssetError(assetId);
      }

      const room = new AssetRoom(record.kind, assetId).toString();
      const received: unknown[] = [];
      const connection = server.connect({
        id: clientId,
        sendFrame: (frame) => received.push(decodeFrame(frame).unwrap()),
        close: () => void 0
      }, {
        subject: clientId,
        role: "default"
      });
      await connection.receive({ room, kind: "join" });

      return {
        received,
        async send(payload) {
          await connection.receive({
            room,
            kind: "message",
            payload
          });
        }
      };
    },
    [Symbol.asyncDispose]: () => opened.disposeAsync()
  };
}
