// Import Third-party Dependencies
import {
  CATALOG_IMPORT,
  DependencyIndex,
  type ImportConflictPolicy
} from "@jolly-pixel/asset-server/client";
import type { AssetReferenceData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { OfflineMode } from "#src/connection/OfflineMode.ts";
import {
  EditorArchives,
  type EditorArchiveTarget
} from "#src/session/EditorArchives.ts";

// CONSTANTS
export const MODEL: AssetReferenceData = {
  id: "model-2",
  kind: "voxelmodel"
};
export const ANIMATION: AssetReferenceData = {
  id: "walk",
  kind: "voxelanimation"
};
const kAnimationPath = "animations/walk.voxelanim.json";

export interface FakeArchivesOptions {
  canImport?: boolean;
  mayImport?: boolean;
  root?: AssetReferenceData;
  live?: boolean;
  policy?: ImportConflictPolicy | null;
  picked?: string | null;
  confirm?: boolean;
  offline?: Partial<OfflineMode>;
  target?: EditorArchiveTarget;
  used?: AssetReferenceData[];
}

export function archiveFile(
  name = "robot.zip"
): File {
  return new File(["content"], name);
}

export function fakeArchives(
  options: FakeArchivesOptions = {}
) {
  const {
    canImport = true,
    mayImport = true,
    live = false,
    policy = "replace",
    picked = "robot.zip",
    confirm = true,
    offline = null,
    target = {
      id: "model-1",
      path: "models/robot.voxelmodel.json"
    },
    used = []
  } = options;
  const root = "root" in options ? options.root : MODEL;
  const entries = live && root !== undefined ? [{ ...root, path: kAnimationPath }] : [];
  const log: string[] = [];
  const dependencies = new DependencyIndex();
  dependencies.set(target.id, used);

  const archives = new EditorArchives({
    session: {
      archive: {
        canImport,
        export: async(assetId) => {
          log.push(`export ${assetId}`);

          return new Blob(["zip"]);
        },
        plan: async() => {
          return {
            root,
            live: entries,
            fresh: [],
            sharedDependents: [],
            incompatible: []
          };
        },
        import: async(_file, { onConflict }) => {
          log.push(`import ${onConflict}`);

          return {
            root,
            created: [],
            replaced: onConflict === "replace" ? entries : [],
            kept: [],
            failed: []
          };
        }
      },
      offline: offline === null ? null : {
        persistent: true,
        reset: async() => void log.push("reset"),
        ...offline
      },
      targetRecord: target,
      catalog: {
        dependencies,
        can: (command) => mayImport || command !== CATALOG_IMPORT,
        record: (id) => (id === ANIMATION.id ? { ...ANIMATION, path: kAnimationPath } : undefined),
        create: async(path, content, created) => {
          const text = new TextDecoder().decode(content ?? undefined);
          log.push(`create ${path} ${created?.kind} ${created?.onConflict} ${text}`);

          return "created";
        }
      }
    },
    accepts: MODEL.kind,
    fallbackName: "model",
    resetWarning: "Everything is deleted.",
    navigator: {
      navigate: async(id, tag) => void log.push(`navigate ${id} ${tag}`)
    },
    browser: {
      location: {
        href: "http://localhost:5173/?target=model-1&room=a",
        assign: (url) => log.push(`assign ${url}`),
        reload: () => log.push("reload")
      },
      pickFile: async(accept) => {
        log.push(`pick ${accept}`);

        return picked === null ? null : archiveFile(picked);
      },
      save: (blob, fileName) => log.push(`save ${fileName} ${blob.size}`),
      askConflictPolicy: async(plan) => {
        log.push(`ask ${plan.live.length}`);

        return policy;
      },
      confirmReset: async(message) => {
        log.push(`confirm ${message}`);

        return confirm;
      }
    }
  });

  return {
    archives,
    log,
    acceptAnimations: () => archives.acceptDependency({
      kind: ANIMATION.kind,
      extension: ".voxelanim.json",
      folder: "animations/"
    }, ({ id, kind }) => log.push(`link ${kind}:${id}`))
  };
}
