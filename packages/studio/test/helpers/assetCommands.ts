// Import Third-party Dependencies
import type {
  CatalogBatchReport,
  ImportConflictPolicy,
  ImportFailure,
  ImportPlan
} from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import {
  AssetCommands,
  type AssetCommandCatalog
} from "../../src/shell/assets/AssetCommands.ts";
import {
  notificationQueue,
  recordErrors
} from "./notifications.ts";

export interface ArchiveFixture {
  plan: ImportPlan | Error;
  failed?: ImportFailure[];
}

export function commandsFailingAt(
  failAt: number,
  archive: ArchiveFixture = {
    plan: new Error("no archive")
  }
) {
  const imports: ImportConflictPolicy[] = [];
  const calls: string[] = [];
  const lists: string[] = [];
  const created: Parameters<AssetCommandCatalog["create"]>[] = [];
  const errors: string[] = [];
  const notifications = notificationQueue();

  async function call(
    name: string,
    target: string
  ): Promise<void> {
    if (calls.push(`${name} ${target}`) - 1 === failAt) {
      throw new Error("disk full");
    }
  }

  async function callEach(
    name: string,
    targets: string[]
  ): Promise<CatalogBatchReport> {
    if (targets.length > 0) {
      lists.push(`${name} ${targets.length}`);
    }
    for (const [applied, target] of targets.entries()) {
      try {
        await call(name, target);
      }
      catch (error) {
        return {
          applied,
          failure: (error as Error).message
        };
      }
    }

    return { applied: targets.length };
  }

  const catalog: AssetCommandCatalog = {
    create: async(...args) => {
      created.push(args);
      await call("create", args[0]);

      return "created";
    },
    duplicate: async(assetId, path, options) => {
      await call("duplicate", [assetId, path, ...options?.companions ?? []].join(" "));

      return "copied";
    },
    renameMany: (renames) => callEach(
      "rename",
      Array.from(renames, (rename) => rename.assetId)
    ),
    removeMany: (assetIds) => callEach("remove", [...assetIds]),
    createFolder: async(path) => {
      await call("createFolder", path);

      return path;
    },
    moveFolder: async(from, to) => {
      await call("moveFolder", `${from} ${to}`);

      return to;
    },
    removeFolder: (path) => call("removeFolder", path),
    exportArchive: async(assetId) => {
      await call("exportArchive", String(assetId));

      return new TextEncoder().encode(`${assetId} archive`);
    },
    planImport: async() => {
      if (archive.plan instanceof Error) {
        throw archive.plan;
      }

      return archive.plan;
    },
    importArchive: async(_content, options) => {
      imports.push(options.onConflict);
      await call("importArchive", options.onConflict);

      return {
        created: [],
        replaced: [],
        kept: [],
        failed: archive.failed ?? []
      };
    },
    replace: async() => {
      return { replaced: true };
    },
    read: async(assetId) => {
      await call("read", assetId);

      return new TextEncoder().encode(assetId);
    }
  };

  return {
    commands: new AssetCommands({
      catalog,
      notifications: recordErrors(notifications, errors)
    }),
    notifications,
    errors,
    calls,
    lists,
    created,
    imports
  };
}
