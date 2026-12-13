// Import Third-party Dependencies
import type { RuntimeEditorContext } from "@jolly-pixel/editor.host";
import "@jolly-pixel/editor.host/ui";
import { bindPresenceStack } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { TerrainAccess } from "../access/TerrainAccess.ts";
import type { TerrainEditing } from "../editing/TerrainEditing.ts";
import "../features/overlays/toolbar/OverlayToolbar.ts";
import "../features/sculpt/toolbar/SculptToolbar.ts";
import { mountEditorPanels } from "./EditorPanels.ts";

// CONSTANTS
const kAccessElements = [
  "terrain-sculpt-toolbar",
  "terrain-material-palette",
  "terrain-poi-panel",
  "terrain-exchange-panel"
].join(",");

export interface EditorShellOptions {
  context: RuntimeEditorContext;
  editing: TerrainEditing;
  teleportToPeer: (clientId: string) => void;
}

export function mountEditorShell(
  { context, editing, teleportToPeer }: EditorShellOptions,
  disposables: Array<() => void>
): void {
  const toolbar = document.querySelector("jolly-editor-toolbar");
  if (toolbar !== null) {
    toolbar.sources = context.toolbar;
  }

  const activityLog = document.querySelector("jolly-log");
  if (activityLog !== null) {
    disposables.push(editing.log.subscribe((entries) => {
      activityLog.entries = entries;
    }));
  }

  const sculptToolbar = document.querySelector("terrain-sculpt-toolbar");
  if (sculptToolbar !== null) {
    sculptToolbar.settings = editing.sculpt;
    sculptToolbar.history = editing.history;
    sculptToolbar.shortcuts = editing.shortcuts;
    disposables.push(
      editing.keyBindings.subscribe("change", () => sculptToolbar.requestUpdate()),
      () => {
        sculptToolbar.settings = null;
        sculptToolbar.history = null;
        sculptToolbar.shortcuts = null;
      }
    );
  }

  const overlayToolbar = document.querySelector("terrain-overlay-toolbar");
  if (overlayToolbar !== null) {
    overlayToolbar.settings = editing.overlaySettings;
    disposables.push(() => {
      overlayToolbar.settings = null;
    });
  }

  mountEditorPanels(context.session, editing, disposables);
  const accessElements = document.querySelectorAll<HTMLElement & { access: TerrainAccess; }>(kAccessElements);
  function publishAccess(): void {
    for (const element of accessElements) {
      element.access = editing.access.current;
    }
  }
  publishAccess();
  disposables.push(editing.access.subscribe("change", publishAccess));

  const presenceStack = document.querySelector("jolly-presence-stack");
  if (presenceStack !== null) {
    disposables.push(bindPresenceStack(presenceStack, editing.presence, teleportToPeer));
  }
}
