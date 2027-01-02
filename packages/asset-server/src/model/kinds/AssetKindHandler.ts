// Import Third-party Dependencies
import type { MessageProtocol } from "@jolly-pixel/network";
import type {
  AssetPath,
  AssetReferenceData
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import type {
  AssetCommandHeader,
  AssetLiveProtocol,
  AssetRelaySchemas
} from "./AssetLiveProtocol.ts";
import type {
  ContentRef,
  ContentRefOptions
} from "./ContentRef.ts";

export interface AssetRoomBinding<TState = unknown> {
  readonly assetId: string;
  readonly kind: string;
  readonly roomId: string;
  readonly state: TState;
  readonly version?: () => number | undefined;
  /**
   * The asset's current path in the project, `undefined` once it is deleted.
   */
  readonly path: () => string | undefined;
  /**
   * Reads another file of the project, such as a configuration file beside
   * the asset. Resolves `null` when the file is missing or the path is
   * reserved or ignored.
   */
  readonly readFile: (path: string) => Promise<Uint8Array | null>;
  /**
   * Holds `bytes` for HTTP fetches while the room is open. Absent when the
   * backend serves no content refs.
   */
  readonly contentRef?: (
    bytes: Uint8Array,
    options?: ContentRefOptions
  ) => Promise<ContentRef>;
}

export interface AssetCommands<
  TState = unknown,
  TCommand extends AssetCommandHeader = AssetCommandHeader,
  TRelay extends object = never
> {
  readonly eventType: string;
  readonly protocol: MessageProtocol;
  /**
   * Ephemeral messages that `live().relay` handles outside arbitration and
   * the event log.
   */
  readonly relay?: AssetRelaySchemas<TRelay>;
  upcast?(
    stored: unknown,
    state?: TState
  ): unknown;

  apply(
    state: TState,
    command: TCommand
  ): void;

  live?(
    binding: AssetRoomBinding<TState>
  ): AssetLiveProtocol<TCommand, TRelay>;
}

export interface ContentWithParts {
  readonly content: Uint8Array;
  /**
   * The parts `content` lists, for a kind that declares parts.
   */
  readonly parts?: ReadonlyMap<string, Uint8Array>;
}

export interface ConvertedCompanion extends ContentWithParts {
  /**
   * Id the converted content uses for this companion. The created companion's
   * id replaces it through the owner kind's `rebind`.
   */
  readonly id: string;
  readonly kind: string;
  /**
   * @default the first extension of the companion's kind
   */
  readonly extension?: string;
}

export interface ConvertedAsset extends ContentWithParts {
  /**
   * Assets created next to the converted one, at its path with each
   * companion's extension.
   * @default []
   */
  readonly companions?: readonly ConvertedCompanion[];
}

export type AssetConversion = (
  content: Uint8Array
) => Promise<ConvertedAsset>;

export interface AssetKindCompanion<TState = unknown> {
  readonly kind: string;

  link(
    state: TState,
    companion: AssetReferenceData
  ): void;
}

export interface AssetParts<
  TState = unknown,
  TCommand extends AssetCommandHeader = AssetCommandHeader
> {
  /**
   * Part file extension, mapped to its media type.
   */
  readonly extension: Readonly<Record<string, string>>;

  touched(
    command: TCommand
  ): Iterable<string>;

  list(
    manifest: Uint8Array
  ): Iterable<string>;

  load(
    state: TState,
    partId: string,
    content: Uint8Array
  ): void;

  serialize(
    state: TState,
    partId: string
  ): Promise<Uint8Array>;
}

export interface AssetPreview {
  /**
   * Media type of `bytes`, one a browser shows in an `<img>`.
   */
  readonly type: string;
  readonly bytes: Uint8Array;
}

export interface AssetBuild<TState = unknown> {
  /**
   * Media type of the built content.
   * @default the type of the asset extension
   */
  readonly type?: string;

  build(
    state: TState,
    content: Uint8Array
  ): Promise<Uint8Array>;

  dependencies?(
    state: TState
  ): readonly AssetReferenceData[];
}

export interface AssetKindHandler<
  TState = unknown,
  TCommand extends AssetCommandHeader = AssetCommandHeader,
  TRelay extends object = never
> {
  readonly kind: string;
  readonly extensions: Readonly<Record<string, string>>;
  readonly match?: readonly string[];
  readonly commands?: AssetCommands<TState, TCommand, TRelay>;
  readonly companions?: readonly AssetKindCompanion<TState>[];
  /**
   * Splits the content into a manifest, which `load` and `serialize` handle,
   * and parts stored, loaded and sent one by one.
   */
  readonly parts?: AssetParts<TState, TCommand>;
  /**
   * Turns another format, keyed by its extension, into this kind's content
   * when a catalog create names that extension in `from`.
   */
  readonly conversions?: Readonly<Record<string, AssetConversion>>;
  /**
   * Largest content, in bytes, a catalog create or replace accepts for this
   * kind, measured before any conversion. At most `MAX_KIND_CONTENT_BYTES`.
   * @default the catalog's `maxContentBytes`
   */
  readonly maxContentBytes?: number;
  /**
   * Turns the asset into the content a game loads, under the same extension.
   * A kind without one cannot be played.
   */
  readonly build?: AssetBuild<TState>;

  create(
    assetId: string,
    path?: AssetPath
  ): TState;

  load(
    state: TState,
    content: Uint8Array
  ): void;

  clear(
    state: TState
  ): void;

  serialize(
    state: TState
  ): Promise<Uint8Array>;

  dependencies?(
    state: TState
  ): readonly AssetReferenceData[];

  rebind?(
    state: TState,
    idMap: ReadonlyMap<string, string>
  ): void;

  preview?(
    state: TState
  ): Promise<AssetPreview | null>;

  summarizeChange?(
    before: TState,
    after: TState
  ): string | null;
}

export type AnyAssetKindHandler = AssetKindHandler<
  unknown,
  AssetCommandHeader,
  object
>;
