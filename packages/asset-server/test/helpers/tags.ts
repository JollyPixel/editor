// Import Internal Dependencies
import {
  AssetTags,
  type AnyAssetKindHandler,
  type AssetTagsOptions,
  type Logger
} from "#src/index.ts";
import {
  ACTOR,
  syncHarness,
  type SyncHarness
} from "./backend.ts";
import {
  COUNTER_INCREMENTED,
  counterHandler,
  type CounterState
} from "./kinds.ts";

export interface TagHarness extends AsyncDisposable {
  readonly sync: SyncHarness;
  readonly tags: AssetTags;
  readonly assetId: string;
  increment(times?: number): Promise<void>;
  liveValue(): number | undefined;
  tag(
    name: string,
    message?: string,
    assetId?: string
  ): ReturnType<AssetTags["create"]>;
  restore(name: string, assetId?: string): ReturnType<AssetTags["restore"]>;
  names(): Promise<string[]>;
}

export interface TagHarnessOptions {
  compact?: boolean;
  handlers?: AnyAssetKindHandler[];
  path?: string;
  content?: string;
  writer?: (sync: SyncHarness) => AssetTagsOptions["writer"];
  logger?: Logger;
}

export async function tagHarness(
  options: TagHarnessOptions = {}
): Promise<TagHarness> {
  const { path = "a.counter", content = path === "a.counter" ? "0" : undefined } = options;
  const sync = await syncHarness({
    handlers: [counterHandler(), ...options.handlers ?? []],
    compact: options.compact
  });
  const { assetId, assetType } = await sync.create(path, content);
  await sync.projector.flush();
  await sync.states.acquire(assetId, assetType);

  const tags = new AssetTags({
    eventStore: sync.eventStore,
    projector: sync.projector,
    writer: options.writer?.(sync) ?? sync.writer,
    flush: (id) => sync.flush(id),
    backups: sync.backups,
    kinds: sync.kinds,
    logger: options.logger
  });

  return {
    sync,
    tags,
    assetId,
    async increment(times = 1) {
      for (let index = 0; index < times; index++) {
        await sync.append(assetId, "counter", COUNTER_INCREMENTED, { action: "increment" });
      }
    },
    liveValue: () => (sync.states.get(assetId)?.state as CounterState | undefined)?.value,
    tag: (name, message, target = assetId) => tags.create({
      assetId: target,
      name,
      message,
      actor: ACTOR
    }),
    restore: (name, target = assetId) => tags.restore({
      assetId: target,
      name,
      actor: ACTOR
    }),
    names: async() => (await tags.list(assetId)).map(({ name }) => name),
    [Symbol.asyncDispose]: () => sync[Symbol.asyncDispose]()
  };
}
