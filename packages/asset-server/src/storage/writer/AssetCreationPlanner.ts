// Import Third-party Dependencies
import {
  AssetPath,
  type AssetReferenceData
} from "@jolly-pixel/asset";
import {
  writableAssetPath,
  type AssetSource
} from "@jolly-pixel/asset-source";
import {
  Err,
  Ok,
  type Result
} from "@openally/result";
import { asError } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type {
  AnyAssetKindHandler,
  ConvertedAsset
} from "../../model/kinds/AssetKindHandler.ts";
import type { AssetKindRegistry } from "../../model/kinds/AssetKindRegistry.ts";
import { UnknownAssetKindError } from "../../model/kinds/errors/UnknownAssetKindError.ts";
import { serializeAsset } from "../../model/kinds/serializeAsset.ts";
import type { AssetProjector } from "../projection/AssetProjector.ts";
import type { AssetPathAllocator } from "./AssetPathAllocator.ts";
import { UnknownAssetError } from "./errors/UnknownAssetError.ts";
import type {
  AssetPayload,
  CompanionLinks,
  CreateAssetInput
} from "./AssetWriteInput.ts";

export interface PlannedAsset extends AssetPayload {
  assetId: string;
  path: string;
  kind: string;
}

export interface AssetCreationPlan {
  owner: PlannedAsset;
  companions: PlannedAsset[];
}

export interface AssetCreationPlannerOptions {
  source: AssetSource;
  kinds: AssetKindRegistry;
  paths: AssetPathAllocator;
  projector: AssetProjector;
}

interface CompanionSource {
  readonly kind: string;
  readonly extension?: string;

  state(
    handler: AnyAssetKindHandler,
    assetId: string
  ): Result<unknown, Error>;

  link(
    owner: unknown,
    companion: AssetReferenceData
  ): void;
}

interface CreationRecipe {
  readonly companions: readonly CompanionSource[];

  owner(
    assetId: string,
    path: AssetPath
  ): Result<unknown, Error>;
}

interface PlannedCompanion {
  source: CompanionSource;
  handler: AnyAssetKindHandler;
  extension: string;
}

interface AllocatedAsset {
  assetId: string;
  path: AssetPath;
}

export class AssetCreationPlanner {
  #source: AssetSource;
  #kinds: AssetKindRegistry;
  #paths: AssetPathAllocator;
  #projector: AssetProjector;

  constructor(
    options: AssetCreationPlannerOptions
  ) {
    this.#source = options.source;
    this.#kinds = options.kinds;
    this.#paths = options.paths;
    this.#projector = options.projector;
  }

  async plan(
    input: CreateAssetInput
  ): Promise<Result<AssetCreationPlan, Error>> {
    const writable = writableAssetPath(this.#source, input.path);
    if (!writable.ok) {
      return Err(writable.val);
    }

    if (input.kind !== undefined && !this.#kinds.has(input.kind)) {
      const error = new UnknownAssetKindError(input.kind);

      return Err(error);
    }

    const requested = new AssetPath(writable.val);
    const handler = input.kind === undefined ?
      this.#kinds.resolve(writable.val) :
      this.#kinds.get(input.kind);

    const { converted } = input;
    try {
      if (converted === undefined) {
        if (input.data !== undefined) {
          return this.#adopt(handler, requested, input, {
            data: input.data,
            dependencies: input.dependencies,
            parts: input.parts
          });
        }

        const linked = this.#linked(handler, input.companions ?? {});

        return linked.ok ?
          await this.#build(
            handler,
            requested,
            input,
            scaffoldRecipe(handler, linked.val)
          ) :
          linked;
      }

      const { content, parts, companions = [] } = converted;
      if (companions.length === 0) {
        return this.#adopt(handler, requested, input, {
          data: content,
          parts
        });
      }

      const recipe = conversionRecipe(handler, this.#kinds, converted);

      return recipe.ok ?
        await this.#build(handler, requested, input, recipe.val) :
        recipe;
    }
    catch (error) {
      return Err(asError(error));
    }
  }

  #adopt(
    handler: AnyAssetKindHandler,
    requested: AssetPath,
    input: CreateAssetInput,
    payload: AssetPayload
  ): Result<AssetCreationPlan, Error> {
    return this.#allocate(requested, [], input).map(({ assetId, path }) => {
      return {
        owner: {
          assetId,
          path: path.toString(),
          kind: handler.kind,
          ...payload
        },
        companions: []
      };
    });
  }

  async #build(
    handler: AnyAssetKindHandler,
    requested: AssetPath,
    input: CreateAssetInput,
    recipe: CreationRecipe
  ): Promise<Result<AssetCreationPlan, Error>> {
    const companions = this.#planCompanions(
      handler,
      requested.extension,
      recipe.companions
    );
    if (!companions.ok) {
      return companions;
    }

    const allocated = this.#allocate(requested, companions.val, input);
    if (!allocated.ok) {
      return allocated;
    }

    const { assetId, path } = allocated.val;
    const owner = recipe.owner(assetId, path);
    if (!owner.ok) {
      return owner;
    }

    const planned: PlannedAsset[] = [];
    for (const { source, handler: companionHandler, extension } of companions.val) {
      const companionPath = path.withExtension(extension).toString();
      const companionId = this.#paths.dormantId(companionPath) ??
        crypto.randomUUID();
      const state = source.state(companionHandler, companionId);
      if (!state.ok) {
        return state;
      }

      source.link(owner.val, {
        id: companionId,
        kind: companionHandler.kind
      });
      planned.push({
        assetId: companionId,
        path: companionPath,
        kind: companionHandler.kind,
        ...await serializeAsset(companionHandler, state.val)
      });
    }

    return Ok({
      owner: {
        assetId,
        path: path.toString(),
        kind: handler.kind,
        ...await serializeAsset(handler, owner.val)
      },
      companions: planned
    });
  }

  #allocate(
    requested: AssetPath,
    siblings: readonly PlannedCompanion[],
    input: CreateAssetInput
  ): Result<AllocatedAsset, Error> {
    const allocated = this.#paths.allocate({
      path: requested,
      siblingExtensions: siblings.map(({ extension }) => extension),
      assetId: input.assetId,
      onPathConflict: input.onPathConflict
    });

    return allocated.map((path) => {
      return {
        assetId: input.assetId ??
          this.#paths.dormantId(path.toString()) ??
          crypto.randomUUID(),
        path
      };
    });
  }

  #linked(
    owner: AnyAssetKindHandler,
    companions: CompanionLinks
  ): Result<ReadonlyMap<string, AssetReferenceData>, Error> {
    const listed = new Set(
      (owner.companions ?? []).map((companion) => companion.kind)
    );
    const linked = new Map<string, AssetReferenceData>();
    for (const [kind, assetId] of Object.entries(companions)) {
      if (!listed.has(kind)) {
        const error = new TypeError(
          `Asset kind "${owner.kind}" has no companion kind "${kind}".`
        );

        return Err(error);
      }

      const projection = this.#projector.desired(assetId);
      if (projection === null) {
        const error = new UnknownAssetError(assetId);

        return Err(error);
      }
      if (projection.kind !== kind) {
        const error = new TypeError(
          `Asset "${projection.path}" is not of the companion kind "${kind}".`
        );

        return Err(error);
      }

      linked.set(kind, {
        id: assetId,
        kind
      });
    }

    return Ok(linked);
  }

  #planCompanions(
    owner: AnyAssetKindHandler,
    extension: string,
    sources: readonly CompanionSource[]
  ): Result<PlannedCompanion[], Error> {
    const extensions = new Set([extension]);
    const companions: PlannedCompanion[] = [];
    for (const source of sources) {
      if (!this.#kinds.has(source.kind)) {
        const error = new UnknownAssetKindError(source.kind);

        return Err(error);
      }

      const handler = this.#kinds.get(source.kind);
      const companionExtension = source.extension ??
        Object.keys(handler.extensions)[0];
      if (
        companionExtension === undefined ||
        extensions.has(companionExtension)
      ) {
        const error = new TypeError(
          `Asset kind "${owner.kind}" lists companion kind ` +
          `"${source.kind}" without a distinct extension.`
        );

        return Err(error);
      }

      extensions.add(companionExtension);
      companions.push({
        source,
        handler,
        extension: companionExtension
      });
    }

    return Ok(companions);
  }
}

function scaffoldRecipe(
  handler: AnyAssetKindHandler,
  linked: ReadonlyMap<string, AssetReferenceData>
): CreationRecipe {
  const companions = handler.companions ?? [];

  return {
    owner: (assetId, path) => {
      const owner = handler.create(assetId, path);
      for (const companion of companions) {
        const reference = linked.get(companion.kind);
        if (reference !== undefined) {
          companion.link(owner, reference);
        }
      }

      return Ok(owner);
    },
    companions: companions
      .filter((companion) => !linked.has(companion.kind))
      .map((companion) => {
        return {
          kind: companion.kind,
          state: (companionHandler, assetId) => Ok(companionHandler.create(assetId)),
          link: (owner, reference) => companion.link(owner, reference)
        };
      })
  };
}

function conversionRecipe(
  handler: AnyAssetKindHandler,
  kinds: AssetKindRegistry,
  converted: ConvertedAsset
): Result<CreationRecipe, Error> {
  const { content, parts, companions = [] } = converted;
  const rebind = handler.rebind?.bind(handler);
  if (rebind === undefined) {
    const error = new TypeError(
      `Asset kind "${handler.kind}" takes converted companions ` +
      "without a rebind to link them."
    );

    return Err(error);
  }

  return Ok({
    owner: (assetId) => kinds
      .decode(handler.kind, assetId, content, parts)
      .map(({ state }) => state),
    companions: companions.map((companion) => {
      return {
        kind: companion.kind,
        extension: companion.extension,
        state: (companionHandler, assetId) => kinds
          .decode(
            companionHandler.kind,
            assetId,
            companion.content,
            companion.parts
          )
          .map(({ state }) => state),
        link: (owner, reference) => rebind(
          owner,
          new Map([[companion.id, reference.id]])
        )
      };
    })
  });
}
