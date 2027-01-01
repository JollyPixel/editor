// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import {
  EVENTS_DB_PATH,
  type AssetEventDataMap
} from "@jolly-pixel/asset-server";
import type { AssetSource } from "@jolly-pixel/asset-source";
import {
  persistence,
  type TypedEventStore
} from "@jolly-pixel/event-store";
import type { Logger } from "@jolly-pixel/network";
import { ReplicatedDatabase } from "@jolly-pixel/sqlite";

// Import Internal Dependencies
import type { Project } from "../../project/node/Project.ts";
import type { ProjectStorage } from "./ProjectStorage.ts";

interface StoredProjectParts {
  source: AssetSource;
  eventStore: TypedEventStore<AssetEventDataMap>;
  resources: AsyncDisposableStack;
}

export class StoredProject implements AsyncDisposable {
  static async open(
    storage: ProjectStorage,
    project: Project,
    logger: Logger
  ): Promise<StoredProject> {
    await using opening = new AsyncDisposableStack();
    const replicated = opening.use(await ReplicatedDatabase.open(
      path.join(project.file.root, EVENTS_DB_PATH),
      {
        client: await storage.events(project.id),
        onError: (error) => {
          logger.withError(error).error("events not replicated");
        }
      }
    ));
    if (replicated.setAside !== null) {
      logger
        .withMetadata({ setAside: replicated.setAside })
        .warn("the storage held newer events, the local ones were set aside");
    }
    const eventStore = opening.use(
      await persistence.sqlite<AssetEventDataMap>(replicated.database)
    );

    return new StoredProject({
      source: storage.assets(project.id),
      eventStore,
      resources: opening.move()
    });
  }

  readonly source: AssetSource;
  readonly eventStore: TypedEventStore<AssetEventDataMap>;
  readonly reconcile = {
    onStart: "once",
    watch: false
  } as const;

  #resources: AsyncDisposableStack;

  private constructor(
    parts: StoredProjectParts
  ) {
    this.source = parts.source;
    this.eventStore = parts.eventStore;
    this.#resources = parts.resources;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.#resources.disposeAsync();
  }
}
