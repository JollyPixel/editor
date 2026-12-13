// Import Third-party Dependencies
import type { SnapshotRequest } from "@jolly-pixel/editor.host";
import {
  STUDIO_SNAPSHOT_TIMEOUT_MS,
  STUDIO_SNAPSHOT_TYPE,
  type StudioFramedView,
  type StudioSnapshot,
  type StudioSnapshotView
} from "@jolly-pixel/server";
import {
  encodeBase64,
  withTimeout
} from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { PreviewRenderOptions } from "../preview/PreviewQueue.ts";
import type { PreviewImage } from "../preview/protocol.ts";
import {
  SnapshotSheet,
  type SheetImage,
  type SnapshotTile
} from "./SnapshotSheet.ts";

export interface SnapshotEditors {
  shows(assetId: string): boolean;
  snapshot(assetId: string, request: SnapshotRequest): Promise<Uint8Array<ArrayBuffer>>;
}

export interface SnapshotPreviews {
  render(assetId: string, options: PreviewRenderOptions): Promise<PreviewImage[]>;
}

export interface SnapshotComposer {
  readonly cell: number;
  compose(tiles: readonly SnapshotTile[]): Promise<SheetImage>;
}

export interface AssetSnapshotsOptions {
  editors: SnapshotEditors;
  previews: SnapshotPreviews;
  /**
   * @default new SnapshotSheet(count, size)
   */
  sheet?: (count: number, size: number) => SnapshotComposer;
}

export class AssetSnapshots {
  readonly #editors: SnapshotEditors;
  readonly #previews: SnapshotPreviews;
  readonly #sheet: (count: number, size: number) => SnapshotComposer;

  constructor(
    options: AssetSnapshotsOptions
  ) {
    this.#editors = options.editors;
    this.#previews = options.previews;
    this.#sheet = options.sheet ?? ((count, size) => new SnapshotSheet(count, size));
  }

  take(
    assetId: string,
    views: readonly StudioSnapshotView[] | undefined,
    size: number
  ): Promise<StudioSnapshot> {
    const chosen = views ?? [this.#editors.shows(assetId) ? "editor" : "iso"];

    return withTimeout(
      this.#take(assetId, [...new Set(chosen)], size),
      STUDIO_SNAPSHOT_TIMEOUT_MS,
      `The studio did not render "${assetId}" within ${STUDIO_SNAPSHOT_TIMEOUT_MS / 1_000} s: ` +
      "keep its editor on screen, or ask for fewer views."
    );
  }

  async #take(
    assetId: string,
    views: StudioSnapshotView[],
    size: number
  ): Promise<StudioSnapshot> {
    const sheet = this.#sheet(views.length, size);
    const framed = views.filter((view): view is StudioFramedView => view !== "editor");
    const [editor, previews] = await Promise.all([
      views.includes("editor") ?
        this.#editors.snapshot(assetId, {
          size: sheet.cell,
          timeoutMs: STUDIO_SNAPSHOT_TIMEOUT_MS
        }) :
        null,
      framed.length > 0 ?
        this.#previews.render(assetId, {
          views: framed,
          size: sheet.cell
        }) :
        []
    ]);
    const tiles: SnapshotTile[] = editor === null ?
      previews :
      [{ view: "editor", image: editor }, ...previews];
    tiles.sort((left, right) => views.indexOf(left.view) - views.indexOf(right.view));
    const image = await sheet.compose(tiles);

    return {
      type: STUDIO_SNAPSHOT_TYPE,
      data: encodeBase64(image.bytes),
      width: image.width,
      height: image.height,
      views
    };
  }
}
