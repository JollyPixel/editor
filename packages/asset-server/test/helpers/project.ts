// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import {
  MemoryAssetSource,
  type AssetSource
} from "@jolly-pixel/asset-source";
import { AssetRoom } from "@jolly-pixel/asset";
import {
  Server,
  type ServerConnection,
  type ServerOptions
} from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  createAssetBackend,
  type AssetBackend,
  type AssetBackendOptions
} from "#src/index.ts";
import type { CatalogClient } from "#src/client/index.ts";
import {
  assetActions,
  type AssetActions
} from "./backend.ts";
import {
  connectCatalog,
  type CatalogConnection
} from "./catalog.ts";
import { liveLinkHandler } from "./kinds.ts";
import { recordingClient } from "./rooms.ts";

export interface AssetProject extends AssetActions, AsyncDisposable {
  readonly backend: AssetBackend;
  readonly source: AssetSource;
  readonly eventStore: EventStore.EventStore;
  link(path: string, ...targets: string[]): Promise<string>;
  editLive(assetId: string, ...targets: string[]): Promise<void>;
  connect(options?: ServerOptions): Promise<CatalogClient>;
}

export async function assetProject(
  options: Partial<AssetBackendOptions> = {}
): Promise<AssetProject> {
  const stack = new AsyncDisposableStack();
  const source = options.source ?? new MemoryAssetSource();
  const eventStore = options.eventStore ?? stack.adopt(
    EventStore.persistence.memory(),
    (store) => store.close()
  );
  const backend = await createAssetBackend({
    handlers: [liveLinkHandler()],
    reconcile: {
      watch: false
    },
    ...options,
    source,
    eventStore
  });
  stack.use(backend);

  const actions = assetActions(backend.writer, source);
  const joined = new Set<string>();
  let editor: ServerConnection | undefined;
  let connection: CatalogConnection | undefined;

  return {
    backend,
    source,
    eventStore,
    ...actions,
    async link(path, ...targets) {
      return (await actions.create(path, targets.join(","))).assetId;
    },
    async editLive(assetId, ...targets) {
      if (editor === undefined) {
        const server = new Server();
        stack.defer(() => server.close());
        backend.attach(server);
        editor = server.connect(recordingClient("editor"), {
          subject: "editor",
          role: "default"
        });
      }

      const room = new AssetRoom("link", assetId).toString();
      if (!joined.has(room)) {
        joined.add(room);
        await editor.receive({ room, kind: "join" });
      }
      await editor.receive({
        room,
        kind: "message",
        payload: { action: "set", targets }
      });
    },
    async connect(serverOptions) {
      if (connection !== undefined) {
        return connection.join();
      }
      connection = stack.use(await connectCatalog(backend, serverOptions));

      return connection.catalog;
    },
    [Symbol.asyncDispose]: () => stack.disposeAsync()
  };
}
