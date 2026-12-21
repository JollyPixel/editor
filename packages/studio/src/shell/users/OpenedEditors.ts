// Import Third-party Dependencies
import type { IconName } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { AssetPath } from "../../catalog/AssetPath.ts";
import type { Whereabouts } from "../../catalog/Whereabouts.ts";
import type { AssetBrowserOptions } from "../assets/AssetBrowser.ts";
import { placeLabel } from "../studioPages.ts";

export interface OpenedEditorsSource extends Pick<
  AssetBrowserOptions,
  "kinds" | "presence"
> {
  catalog: Pick<AssetBrowserOptions["catalog"], "record">;
}

export interface OpenedEditor {
  readonly assetId: string;
  readonly title: string;
  readonly path: string;
  readonly icon: IconName;
  readonly active: boolean;
  readonly mine: boolean;
}

export class OpenedEditors {
  readonly rows: readonly OpenedEditor[];
  readonly unreadable: number;
  readonly active: OpenedEditor | null;
  readonly place: string | null;
  readonly activeUnreadable: boolean;

  constructor(
    whereabouts: Whereabouts | null,
    source: OpenedEditorsSource
  ) {
    const { catalog, kinds, presence } = source;
    const rows: OpenedEditor[] = [];
    for (const assetId of whereabouts?.open ?? []) {
      const record = catalog.record(assetId);
      if (record === undefined || !kinds.canEdit(record.kind)) {
        continue;
      }

      const path = AssetPath.parse(record.path);
      rows.push({
        assetId,
        title: kinds.trimExtension(record.kind, path.name),
        path: path.toString(),
        icon: kinds.kindIcon(record.kind),
        active: assetId === whereabouts?.active,
        mine: presence?.shows(assetId) === true
      });
    }

    this.rows = rows;
    this.unreadable = (whereabouts?.open.length ?? 0) - rows.length;
    this.active = rows.find((row) => row.active) ?? null;
    this.activeUnreadable = this.active === null &&
      whereabouts !== null &&
      whereabouts.active !== null;
    const place = whereabouts?.place ?? null;
    this.place = place === null ? null : placeLabel(place);
  }
}
