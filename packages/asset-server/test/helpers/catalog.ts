// Import Third-party Dependencies
import {
  Client,
  LoopbackTransport,
  Server,
  type ServerOptions
} from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  CatalogExtension,
  CatalogProjection,
  silentLogger,
  type AssetBackend,
  type CatalogBackend,
  type CatalogCommand,
  type CatalogMessage
} from "#src/index.ts";
import { CatalogClient } from "#src/client/index.ts";
import {
  catalogBackend,
  syncHarness,
  type SyncHarness
} from "./backend.ts";
import {
  recordingClient,
  recordingRoom,
  roomPeer
} from "./rooms.ts";

export interface CatalogRoomHarness extends AsyncDisposable {
  readonly sync: SyncHarness;
  readonly projection: CatalogProjection;
  readonly backend: CatalogBackend;
  readonly extension: CatalogExtension;
  readonly broadcasts: CatalogMessage[];
  join(clientId: string): CatalogMessage;
  send(command: CatalogCommand): Promise<CatalogMessage>;
}

export async function catalogRoom(
  maxContentBytes?: number
): Promise<CatalogRoomHarness> {
  const sync = await syncHarness();
  const projection = new CatalogProjection({
    projector: sync.projector
  });
  projection.load();
  projection.start();

  const backend = catalogBackend(sync, projection);
  const extension = new CatalogExtension({
    backend,
    maxContentBytes
  });
  const { broadcasts, direct, context } = recordingRoom();

  function received(
    clientId: string
  ): CatalogMessage {
    return direct.findLast(
      (message) => message.clientId === clientId
    )?.payload as CatalogMessage;
  }

  function join(
    clientId: string
  ): CatalogMessage {
    extension.onClientConnect(recordingClient(clientId), roomPeer(clientId), context);

    return received(clientId);
  }
  join("A");

  return {
    sync,
    projection,
    backend,
    extension,
    broadcasts: broadcasts as CatalogMessage[],
    join,
    async send(command) {
      await extension.onMessage("A", command, context);

      return received("A");
    },
    async [Symbol.asyncDispose]() {
      extension.dispose();
      projection.close();
      await sync[Symbol.asyncDispose]();
    }
  };
}

export interface CatalogConnection extends AsyncDisposable {
  readonly catalog: CatalogClient;
  join(): Promise<CatalogClient>;
}

export async function connectCatalog(
  backend: AssetBackend,
  options: ServerOptions = {}
): Promise<CatalogConnection> {
  const server = new Server({
    ...options,
    logger: silentLogger()
  });
  const detach = backend.attach(server);
  const transport = new LoopbackTransport({ server });
  const members: { catalog: CatalogClient; client: Client; }[] = [];

  async function join(): Promise<CatalogClient> {
    const client = new Client({
      socket: () => transport.connect()
    });
    const catalog = await CatalogClient.connect(client);
    members.push({ catalog, client });

    return catalog;
  }

  return {
    catalog: await join(),
    join,
    async [Symbol.asyncDispose]() {
      for (const { catalog, client } of members) {
        catalog.dispose();
        client.destroy();
      }
      detach();
      await server.close();
    }
  };
}
