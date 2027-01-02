// Import Third-party Dependencies
import {
  Extension,
  type ClientHandle,
  type MessageProtocols,
  type RoomPeer,
  type RoomBroadcast,
  type RoomContext
} from "@jolly-pixel/network";
import type * as EventStore from "@jolly-pixel/event-store";
import {
  Err,
  Ok,
  type Result
} from "@openally/result";
import {
  asError,
  TaskChain
} from "@jolly-pixel/utils";

// Import Internal Dependencies
import { catalogProtocols } from "../protocol.schema.ts";
import {
  CATALOG_APPLIED,
  CATALOG_CREATE,
  CATALOG_CREATE_FOLDER,
  CATALOG_DELETE,
  CATALOG_DELETE_FOLDER,
  CATALOG_DUPLICATE,
  CATALOG_EXPORT,
  CATALOG_IMPORT,
  CATALOG_MOVE_FOLDER,
  CATALOG_PLAN,
  CATALOG_PREVIEW,
  CATALOG_PROGRESS,
  CATALOG_QUERIES,
  CATALOG_READ,
  CATALOG_RENAME,
  CATALOG_REJECTED,
  CATALOG_REPLACE,
  CATALOG_RESTORE,
  CATALOG_ROOM,
  CATALOG_SNAPSHOT,
  CATALOG_TAG,
  CATALOG_TAGS,
  CATALOG_UNTAG,
  type CatalogApplied,
  type CatalogChange,
  type CatalogCommand,
  type CatalogCreateCommand,
  type CatalogDuplicateCommand,
  type CatalogExportCommand,
  type CatalogImportCommand,
  type CatalogMessage,
  type CatalogPlanCommand,
  type CatalogProgress,
  type CatalogPreviewCommand,
  type CatalogReadCommand,
  type CatalogReplaceCommand,
  type CatalogRestoreCommand,
  type CatalogStage,
  type CatalogTagCommand
} from "../protocol.ts";
import type { CatalogActivity } from "../CatalogActivity.ts";
import type { CatalogFolders } from "../CatalogFolders.ts";
import type { AssetPreviews } from "../derived/AssetPreviews.ts";
import { CatalogOutbox } from "./CatalogOutbox.ts";
import { CatalogContent } from "./CatalogContent.ts";
import { StoredAssets } from "../StoredAssets.ts";
import { AssetHasDependentsError } from "./errors/AssetHasDependentsError.ts";
import { duplicateAsset } from "../duplicateAsset.ts";
import { toActor } from "../../model/events/AssetEvents.ts";
import type { ArchiveBackend } from "../archive/ArchiveBackend.ts";
import { exportAssetArchive } from "../archive/exportAssetArchive.ts";
import type { ArchiveLimits } from "../archive/ArchiveLimits.ts";
import { resolveArchiveLimits } from "../archive/format/ArchiveBudget.ts";
import {
  importAssetArchive,
  planAssetImport
} from "../archive/import/importAssetArchive.ts";
import type { AssetTags } from "../tags/AssetTags.ts";
import { UnknownAssetError } from "../../storage/writer/errors/UnknownAssetError.ts";

// CONSTANTS
export const DEFAULT_CATALOG_MAX_CONTENT_BYTES = 16 * 1024 * 1024;

export interface CatalogBackend extends ArchiveBackend {
  readonly activity: CatalogActivity;
  readonly folders: CatalogFolders;
  readonly tags: AssetTags;
  readonly previews: AssetPreviews;
}

export interface CatalogPolicy {
  /**
   * Decoded size cap of a catalog payload: created content and archives.
   * The `maxContentBytes` of a kind's handler replaces it for content of that
   * kind.
   * @default DEFAULT_CATALOG_MAX_CONTENT_BYTES
   */
  maxContentBytes?: number;
  /**
   * Decoded size caps of an archive received by plan and import, or built
   * by export.
   */
  archiveLimits?: ArchiveLimits;
  /**
   * Refuse a delete command aimed at an asset other assets still reference.
   * Reconciliation is never refused.
   * @default true
   */
  deleteProtection?: boolean;
}

export interface CatalogExtensionOptions extends CatalogPolicy {
  backend: CatalogBackend;
  id?: string;
}

export class CatalogExtension extends Extension<CatalogCommand> {
  readonly id: string;
  readonly name = CATALOG_ROOM;
  readonly protocols: MessageProtocols = catalogProtocols;
  override readonly queries = CATALOG_QUERIES;

  #backend: CatalogBackend;
  #content: CatalogContent;
  #archiveLimits: Required<ArchiveLimits>;
  #deleteProtection: boolean;
  #broadcast: RoomBroadcast | null = null;
  #members = new Set<string>();
  readonly #outbox = new CatalogOutbox(
    (message) => this.#broadcast?.broadcast(message)
  );
  #onChanged: (change: CatalogChange) => void;
  #onFolders: (folders: readonly string[]) => void;
  #onTags: (assetId: string) => void;
  #tagReads = new TaskChain();
  #snapshot: CatalogMessage | null = null;

  constructor(
    options: CatalogExtensionOptions
  ) {
    super();

    this.id = options.id ?? CATALOG_ROOM;
    this.#backend = options.backend;
    this.#archiveLimits = resolveArchiveLimits(options.archiveLimits);
    this.#content = new CatalogContent({
      kinds: options.backend.kinds,
      maxContentBytes: options.maxContentBytes ??
        DEFAULT_CATALOG_MAX_CONTENT_BYTES,
      archiveLimits: this.#archiveLimits
    });
    this.#deleteProtection = options.deleteProtection ?? true;
    this.#onChanged = (change) => {
      this.#snapshot = null;
      this.#outbox.pushChange(change);
    };
    this.#onFolders = (folders) => {
      this.#snapshot = null;
      this.#outbox.pushFolders(folders);
    };
    this.#onTags = (assetId) => {
      this.#outbox
        .hold(() => this.#tagReads.run(async() => {
          this.#outbox.pushTags(assetId, await this.#backend.tags.list(assetId));
        }))
        .catch(() => undefined);
    };
    this.#backend.catalog.on(
      "changed",
      this.#onChanged
    );
    this.#backend.folders.on(
      "changed",
      this.#onFolders
    );
    this.#backend.tags.on(
      "changed",
      this.#onTags
    );
  }

  override onClientConnect(
    client: ClientHandle,
    _peer: RoomPeer,
    context: RoomContext
  ): void {
    this.#broadcast = context.room;
    this.#members.add(client.id);

    context.room.sendTo(client.id, this.#joinSnapshot());
  }

  override onClientDisconnect(
    clientId: string
  ): void {
    this.#members.delete(clientId);
    if (this.#members.size === 0) {
      this.#broadcast = null;
    }
  }

  override async onMessage(
    clientId: string,
    command: CatalogCommand,
    context: RoomContext
  ): Promise<void> {
    function progress(
      stage: CatalogStage
    ): void {
      context.room.sendTo(clientId, {
        type: CATALOG_PROGRESS,
        requestId: command.requestId,
        stage
      } satisfies CatalogMessage);
    }
    const actor = toActor(context.identity);
    const result = await this.#execute(
      command,
      actor,
      progress
    )
      .catch((error: unknown) => Err(asError(error)));

    this.#outbox.flush();
    if (result.ok) {
      this.#backend.activity.emit("applied", {
        applied: result.val,
        actor
      });
    }
    context.room.sendTo(clientId, result.ok ?
      {
        type: CATALOG_APPLIED,
        requestId: command.requestId,
        ...result.val
      } satisfies CatalogMessage :
      {
        type: CATALOG_REJECTED,
        requestId: command.requestId,
        command: command.type,
        reason: result.val.message
      } satisfies CatalogMessage
    );
  }

  override dispose(): void {
    this.#backend.catalog.off(
      "changed",
      this.#onChanged
    );
    this.#backend.folders.off(
      "changed",
      this.#onFolders
    );
    this.#backend.tags.off(
      "changed",
      this.#onTags
    );
    this.#members.clear();
    this.#broadcast = null;
  }

  #joinSnapshot(): CatalogMessage {
    const { catalog, folders } = this.#backend;
    this.#snapshot ??= Object.freeze({
      type: CATALOG_SNAPSHOT,
      manifest: catalog.snapshot(),
      dependencies: catalog.dependencies.toJSON(),
      folders: folders.toJSON()
    } satisfies CatalogMessage);

    return this.#snapshot;
  }

  async #execute(
    command: CatalogCommand,
    actor: EventStore.Actor,
    progress: CatalogProgress
  ): Promise<Result<CatalogApplied, Error>> {
    const { writer, folders, tags } = this.#backend;

    switch (command.type) {
      case CATALOG_CREATE:
        return this.#create(command, actor, progress);
      case CATALOG_DUPLICATE:
        return this.#duplicate(command, actor);
      case CATALOG_RENAME:
        return this.#applyEach(
          command.type,
          command.renames,
          (rename) => writer.rename({
            assetId: rename.assetId,
            to: rename.to,
            actor
          })
        );
      case CATALOG_DELETE: {
        const { type, assetIds, force } = command;

        return this.#applyEach(
          type,
          assetIds,
          (assetId) => this.#remove(assetId, force, actor)
        );
      }
      case CATALOG_CREATE_FOLDER:
        return Ok({
          command: command.type,
          path: await folders.create(command.path)
        });
      case CATALOG_MOVE_FOLDER:
        return Ok({
          command: command.type,
          from: command.from,
          path: await folders.move(command.from, command.to)
        });
      case CATALOG_DELETE_FOLDER:
        return Ok({
          command: command.type,
          path: await folders.delete(command.path)
        });
      case CATALOG_EXPORT:
        return this.#export(command);
      case CATALOG_PLAN:
        return this.#plan(command);
      case CATALOG_IMPORT:
        return this.#import(command, actor);
      case CATALOG_TAGS:
        return Ok({
          command: command.type,
          assetId: command.assetId,
          tags: await tags.list(command.assetId)
        });
      case CATALOG_TAG:
        return this.#tag(command, actor);
      case CATALOG_UNTAG: {
        const { type, assetId, name } = command;

        return (await tags.delete(assetId, name)).map(() => {
          return {
            command: type,
            assetId,
            name
          };
        });
      }
      case CATALOG_RESTORE:
        return this.#restore(command, actor);
      case CATALOG_REPLACE:
        return this.#replace(command, actor);
      case CATALOG_READ:
        return this.#read(command);
      case CATALOG_PREVIEW:
        return this.#preview(command);
      default:
        return command satisfies never;
    }
  }

  async #preview(
    command: CatalogPreviewCommand
  ): Promise<Result<CatalogApplied, Error>> {
    const { assetId } = command;
    const preview = await this.#backend.previews.preview(assetId);

    return preview.map((value) => {
      return {
        command: command.type,
        assetId,
        preview: value
      };
    });
  }

  async #tag(
    command: CatalogTagCommand,
    actor: EventStore.Actor
  ): Promise<Result<CatalogApplied, Error>> {
    const created = await this.#backend.tags.create({
      assetId: command.assetId,
      name: command.name,
      message: command.message,
      actor
    });

    return created.map((tag) => {
      return {
        command: command.type,
        tag
      };
    });
  }

  async #restore(
    command: CatalogRestoreCommand,
    actor: EventStore.Actor
  ): Promise<Result<CatalogApplied, Error>> {
    const restored = await this.#backend.tags.restore({
      assetId: command.assetId,
      name: command.name,
      actor
    });

    return restored.map((report) => {
      return {
        command: command.type,
        report
      };
    });
  }

  async #replace(
    command: CatalogReplaceCommand,
    actor: EventStore.Actor
  ): Promise<Result<CatalogApplied, Error>> {
    const { assetId, from } = command;
    const record = this.#backend.catalog.record(assetId);
    if (record === undefined) {
      const error = new UnknownAssetError(assetId);

      return Err(error);
    }

    const data = await this.#content.replacement(
      record.kind.value,
      command.content,
      from
    );
    if (!data.ok) {
      return data;
    }

    const replaced = await this.#backend.tags.replace({
      assetId,
      data: data.val,
      actor
    });

    return replaced.map((report) => {
      return {
        command: command.type,
        assetId,
        report
      };
    });
  }

  async #read(
    command: CatalogReadCommand
  ): Promise<Result<CatalogApplied, Error>> {
    const { assetId } = command;
    await this.#backend.flush(assetId);
    const stored = await new StoredAssets(this.#backend).read(assetId);
    if (!stored.ok) {
      return stored;
    }

    const { record, content: data } = stored.val;

    return this.#content.withinKindLimit(record.kind.value, data).map((content) => {
      return {
        command: command.type,
        assetId,
        content
      };
    });
  }

  async #create(
    command: CatalogCreateCommand,
    actor: EventStore.Actor,
    progress: CatalogProgress
  ): Promise<Result<CatalogApplied, Error>> {
    const created = await this.#content.created(command, progress);
    if (!created.ok) {
      return created;
    }

    progress("writing");
    const written = await this.#backend.writer.create({
      path: command.path,
      kind: command.kind,
      onPathConflict: command.onConflict,
      actor,
      ...created.val
    });

    return written.map((event) => {
      return {
        command: command.type,
        assetId: event.assetId
      };
    });
  }

  async #duplicate(
    command: CatalogDuplicateCommand,
    actor: EventStore.Actor
  ): Promise<Result<CatalogApplied, Error>> {
    const { type, assetId, path, companions } = command;
    const duplicated = await duplicateAsset(this.#backend, {
      assetId,
      path,
      companions,
      actor
    });

    return duplicated.map((event) => {
      return {
        command: type,
        assetId: event.assetId
      };
    });
  }

  async #export(
    command: CatalogExportCommand
  ): Promise<Result<CatalogApplied, Error>> {
    const archive = await exportAssetArchive(this.#backend, {
      root: command.root,
      limits: this.#archiveLimits
    });

    return archive
      .andThen((bytes) => this.#content.withinCatalogLimit(bytes))
      .map((content) => {
        return {
          command: command.type,
          content
        };
      });
  }

  #plan(
    command: CatalogPlanCommand
  ): Result<CatalogApplied, Error> {
    return this.#content.archive(command.content)
      .andThen((archive) => planAssetImport(this.#backend, archive))
      .map((plan) => {
        return {
          command: command.type,
          plan
        };
      });
  }

  async #import(
    command: CatalogImportCommand,
    actor: EventStore.Actor
  ): Promise<Result<CatalogApplied, Error>> {
    const archive = this.#content.archive(command.content);
    if (!archive.ok) {
      return archive;
    }

    const report = await importAssetArchive(this.#backend, archive.val, {
      onConflict: command.onConflict,
      actor
    });

    return report.map((value) => {
      return {
        command: command.type,
        report: value
      };
    });
  }

  #applyEach<TEntry>(
    command: typeof CATALOG_RENAME | typeof CATALOG_DELETE,
    entries: readonly TEntry[],
    write: (entry: TEntry) => Promise<Result<EventStore.Event, Error>>
  ): Promise<Result<CatalogApplied, Error>> {
    return this.#outbox.hold(async() => {
      let applied = 0;
      for (const entry of entries) {
        const written = await write(entry)
          .catch((error: unknown) => Err(asError(error)));
        if (!written.ok) {
          return Ok({
            command,
            applied,
            failure: written.val.message
          });
        }
        applied++;
      }

      return Ok({
        command,
        applied
      });
    });
  }

  async #remove(
    assetId: string,
    force: boolean | undefined,
    actor: EventStore.Actor
  ): Promise<Result<EventStore.Event, Error>> {
    const deletable = this.#deletable(assetId, force);
    if (!deletable.ok) {
      return deletable;
    }

    return this.#backend.writer.remove({
      assetId,
      actor
    });
  }

  #deletable(
    assetId: string,
    force: boolean | undefined
  ): Result<void, AssetHasDependentsError> {
    if (!this.#deleteProtection || force === true) {
      return Ok(undefined);
    }

    const dependents = this.#backend.catalog
      .listDependents(assetId)
      .map((record) => {
        return {
          id: record.id.value,
          path: record.path.toString()
        };
      });

    if (dependents.length === 0) {
      return Ok(undefined);
    }

    const error = new AssetHasDependentsError(assetId, dependents);

    return Err(error);
  }
}
