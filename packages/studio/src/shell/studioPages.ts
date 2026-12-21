// Import Internal Dependencies
import {
  HOME_TAB_ID,
  type ShellPage
} from "../tabs/EditorTabs.ts";

// CONSTANTS
export const SETTINGS_TAB_ID = "studio:settings";
export const DOCS_TAB_ID = "studio:docs";
export const DEBUG_TAB_ID = "studio:debug";

export type StudioPageId =
  | typeof SETTINGS_TAB_ID
  | typeof DOCS_TAB_ID
  | typeof DEBUG_TAB_ID;

export interface StudioPage extends Omit<ShellPage, "id" | "element"> {
  id: StudioPageId;
  /**
   * Imports the module that defines the page's element.
   */
  load: () => Promise<unknown>;
}

export const STUDIO_PAGES: readonly StudioPage[] = [
  {
    id: SETTINGS_TAB_ID,
    label: "Settings",
    icon: "settings",
    load: () => import("./settings/StudioSettings.ts")
  },
  {
    id: DOCS_TAB_ID,
    label: "Docs",
    icon: "book",
    load: () => import("./docs/StudioDocs.ts")
  },
  {
    id: DEBUG_TAB_ID,
    label: "Debug",
    icon: "bug",
    restored: false,
    load: () => import("./debug/StudioDebug.ts")
  }
];

export function placeLabel(
  placeId: string
): string | null {
  return placeId === HOME_TAB_ID ?
    "Home" :
    STUDIO_PAGES.find((page) => page.id === placeId)?.label ?? null;
}
