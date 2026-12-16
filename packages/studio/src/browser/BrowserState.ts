// Import Third-party Dependencies
import * as z from "zod";
import {
  GAME_EXPORT_ASSETS,
  type GameExportAssets
} from "@jolly-pixel/server";
import {
  LocalStorageAdapter,
  type StorageAdapter
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { TextZoom } from "../shell/TextZoom.ts";
import { SavedTabs } from "../tabs/SavedTabs.ts";

// CONSTANTS
export const TABS_STORAGE_KEY = "studio:tabs";
export const ASSET_KIND_STORAGE_KEY = "studio:asset-kind";
export const COLLAPSED_FOLDERS_STORAGE_KEY = "studio:asset-collapsed";
export const SETTINGS_SECTION_STORAGE_KEY = "studio:settings-section";
export const DOCS_PAGE_STORAGE_KEY = "studio:docs-page";
export const DOCS_ZOOM_STORAGE_KEY = "studio:docs-zoom";
export const README_ZOOM_STORAGE_KEY = "studio:readme-zoom";
export const EXPORT_TARGET_STORAGE_KEY = "studio:export-target";
export const EXPORT_ASSETS_STORAGE_KEY = "studio:export-assets";
const kFolderPathsSchema = z.array(z.string());
const kExportAssetsSchema = z.enum(GAME_EXPORT_ASSETS).catch("reachable");

export class BrowserState {
  readonly storage: StorageAdapter;

  constructor(
    storage: StorageAdapter = new LocalStorageAdapter()
  ) {
    this.storage = storage;
  }

  get tabs(): SavedTabs {
    return SavedTabs.parse(
      this.storage.get(TABS_STORAGE_KEY)
    );
  }

  set tabs(
    saved: SavedTabs
  ) {
    this.storage.set(
      TABS_STORAGE_KEY,
      JSON.stringify(saved)
    );
  }

  get assetKind(): string {
    return this.storage.get(
      ASSET_KIND_STORAGE_KEY
    ) ?? "";
  }

  set assetKind(
    kind: string
  ) {
    this.storage.set(
      ASSET_KIND_STORAGE_KEY,
      kind
    );
  }

  get settingsSection(): string {
    return this.storage.get(
      SETTINGS_SECTION_STORAGE_KEY
    ) ?? "";
  }

  set settingsSection(
    id: string
  ) {
    this.storage.set(
      SETTINGS_SECTION_STORAGE_KEY,
      id
    );
  }

  get docsPage(): string {
    return this.storage.get(
      DOCS_PAGE_STORAGE_KEY
    ) ?? "";
  }

  set docsPage(
    id: string
  ) {
    this.storage.set(
      DOCS_PAGE_STORAGE_KEY,
      id
    );
  }

  get docsZoom(): TextZoom {
    return TextZoom.parse(
      this.storage.get(DOCS_ZOOM_STORAGE_KEY)
    );
  }

  set docsZoom(
    zoom: TextZoom
  ) {
    this.storage.set(
      DOCS_ZOOM_STORAGE_KEY,
      String(zoom)
    );
  }

  get readmeZoom(): TextZoom {
    return TextZoom.parse(
      this.storage.get(README_ZOOM_STORAGE_KEY)
    );
  }

  set readmeZoom(
    zoom: TextZoom
  ) {
    this.storage.set(
      README_ZOOM_STORAGE_KEY,
      String(zoom)
    );
  }

  get exportTarget(): string {
    return this.storage.get(
      EXPORT_TARGET_STORAGE_KEY
    ) ?? "";
  }

  set exportTarget(
    name: string
  ) {
    this.storage.set(
      EXPORT_TARGET_STORAGE_KEY,
      name
    );
  }

  get exportAssets(): GameExportAssets {
    return kExportAssetsSchema.parse(
      this.storage.get(EXPORT_ASSETS_STORAGE_KEY)
    );
  }

  set exportAssets(
    assets: GameExportAssets
  ) {
    this.storage.set(
      EXPORT_ASSETS_STORAGE_KEY,
      assets
    );
  }

  get collapsedFolders(): ReadonlySet<string> {
    const paths = parseFolderPaths(
      this.storage.get(COLLAPSED_FOLDERS_STORAGE_KEY)
    );

    return new Set(paths);
  }

  set collapsedFolders(
    paths: ReadonlySet<string>
  ) {
    this.storage.set(
      COLLAPSED_FOLDERS_STORAGE_KEY,
      JSON.stringify([...paths])
    );
  }
}

function parseFolderPaths(
  text: string | null
): string[] {
  if (text === null) {
    return [];
  }

  try {
    return kFolderPathsSchema
      .catch([])
      .parse(JSON.parse(text));
  }
  catch {
    return [];
  }
}
