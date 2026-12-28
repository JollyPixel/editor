// Import Third-party Dependencies
import type { RegistrationHandle } from "@jolly-pixel/console";
import {
  PIXEL_ART_KIND,
  pixelArtDocumentKind
} from "@jolly-pixel/asset.pixel-art/client";
import {
  bindPeerStack,
  followKeyBindings,
  type EditorContext,
  type EditorSession,
  type HostedRuntime,
  type PageEditorDefinition
} from "@jolly-pixel/editor.host";
import type { PixelArtCanvas } from "@jolly-pixel/pixel-draw.renderer";
import type { Runtime } from "@jolly-pixel/backend.three";
import { LocalStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  TextureName,
  UvNetLibrary,
  pixelArtConsole,
  type PixelDrawPanel
} from "#src/index.ts";
import { PIXEL_ART_KEYBINDINGS } from "#src/preferences.ts";
import { PanelScope } from "./PanelScope.ts";
import { RoomPeers } from "../collaboration/RoomPeers.ts";
import { ViewMirror } from "../collaboration/ViewMirror.ts";
import type { PixelArtFeatures } from "./PixelArtFeatures.ts";
import { EditorPreferences } from "../state/EditorPreferences.ts";
import {
  TextureTabs,
  type TextureLease
} from "../textures/TextureTabs.ts";
import type { PreviewPane } from "../preview/PreviewPane.ts";

// CONSTANTS
const kStorage = new LocalStorageAdapter();
const kTextureKind = pixelArtDocumentKind();
const kColorDockedStorageKey = "pixel-art:color-docked";
const kZoom = {
  min: 1,
  max: 32
};
const kStarterRegionId = "pixel-draw-demo:starter-region";
const kStarterRegionSize = 16;
const kUvOverflow = 32;

export type PreviewPaneLoader = () => Promise<typeof PreviewPane>;

export interface PixelArtEditorOptions {
  features: PixelArtFeatures;
  loadPreview: PreviewPaneLoader | null;
}

export interface PixelArtEditorParts {
  panel: PixelDrawPanel;
  scope: PanelScope;
  preview: PreviewPane | null;
  session: EditorSession;
  target: TextureLease;
  tabs: TextureTabs;
  consoleFeatures: RegistrationHandle;
  preferences: EditorPreferences;
  following: Array<() => void>;
}

export class PixelArtEditor {
  static definition(
    options: PixelArtEditorOptions
  ): PageEditorDefinition<PixelArtEditor> {
    return {
      accepts: PIXEL_ART_KIND,
      identity: {
        title: "Join pixel art"
      },
      kinds: [kTextureKind],
      mount: (context) => PixelArtEditor.mount(context, options)
    };
  }

  static async mount(
    context: EditorContext,
    options: PixelArtEditorOptions
  ): Promise<PixelArtEditor> {
    const { features, loadPreview } = options;
    const { session, commands } = context;

    const panel = document.querySelector("pixel-draw-panel");
    const scopeElement = document.querySelector("jolly-scope");
    if (panel === null || scopeElement === null) {
      throw new Error("PixelArtEditor: the page needs a <pixel-draw-panel> and a <jolly-scope>.");
    }
    panel.colorDocked = kStorage.get(kColorDockedStorageKey) === "true";
    panel.allowUvCreateDelete = features.uvCreateDelete;
    panel.uvResize = features.uvResize;
    panel.uvOverflow = kUvOverflow;
    panel.textureResizable = true;
    panel.textureImportPolicy = features.importPolicy;
    const uvNets = new UvNetLibrary();
    panel.uvNets = uvNets;

    const previewType = loadPreview === null
      ? null
      : await loadPreview();
    previewType?.layout(panel);
    const scope = new PanelScope(panel, scopeElement);
    await panel.updateComplete;

    const keyBindingSettings = followKeyBindings(
      context.preferences,
      PIXEL_ART_KEYBINDINGS,
      (message) => console.warn(message)
    );
    panel.keyBindings = keyBindingSettings;

    const target = session.targetLease(kTextureKind);
    const { record } = target;
    const preferences = new EditorPreferences(kStorage, context.preferences, panel);
    const following: Array<() => void> = [];
    let mirror: ViewMirror | null = null;
    const canvas = await panel.initialize({
      id: record.id,
      name: TextureName.fromPath(record.path).value,
      tooltip: record.path,
      document: target.document,
      defaultMode: preferences.mode,
      onModeChange: (mode) => {
        preferences.mode = mode;
        mirror?.share();
      },
      zoom: kZoom,
      brush: {
        size: 1
      }
    });
    const preview = previewType === null ?
      null :
      await previewType.open({
        panel,
        canvasManager: canvas,
        commands
      });

    const tabs = new TextureTabs({
      panel,
      session,
      kind: kTextureKind,
      addDelay: features.addDelay
    });
    await tabs.attach(target, canvas);
    if (features.starterRegion) {
      selectStarterRegion(canvas);
    }
    const shared = new ViewMirror({
      room: target.room,
      panel
    });
    mirror = shared;
    following.push(() => shared.dispose());
    const presenceStack = document.querySelector("jolly-presence-stack");
    if (presenceStack !== null) {
      const peers = new RoomPeers(target.room);
      following.push(
        bindPeerStack(presenceStack, peers, (clientId) => shared.showPeer(clientId)),
        () => peers.dispose()
      );
    }

    return new PixelArtEditor({
      panel,
      scope,
      preview,
      session,
      target,
      tabs,
      preferences,
      following,
      consoleFeatures: pixelArtConsole(commands, {
        keyBindingSettings,
        uvNets
      })
    });
  }

  readonly #scope: PanelScope;
  readonly #consoleFeatures: RegistrationHandle;
  readonly #preferences: EditorPreferences;
  readonly #following: Array<() => void>;

  readonly ready: Promise<void>;
  readonly runtime: Runtime | null;
  readonly hostedRuntime: HostedRuntime | null;
  readonly panel: PixelDrawPanel;
  readonly preview: PreviewPane | null;
  readonly session: EditorSession;
  readonly tabs: TextureTabs;

  constructor(
    parts: PixelArtEditorParts
  ) {
    this.panel = parts.panel;
    this.preview = parts.preview;
    this.session = parts.session;
    this.tabs = parts.tabs;
    this.#scope = parts.scope;
    this.#consoleFeatures = parts.consoleFeatures;
    this.#preferences = parts.preferences;
    this.#following = parts.following;
    this.#activatePreferences();
    this.panel.addEventListener("texture-change", this.#activatePreferences);
    this.panel.addEventListener(
      "color-docked-change",
      this.#saveColorDocked
    );
    this.hostedRuntime = parts.preview?.editorRuntime ?? null;
    this.runtime = parts.preview?.editorRuntime.runtime ?? null;
    this.ready = parts.target.ready;
  }

  dispose(): void {
    for (const release of this.#following.splice(0)) {
      release();
    }
    this.panel.removeEventListener("texture-change", this.#activatePreferences);
    this.#preferences.dispose();
    this.panel.removeEventListener(
      "color-docked-change",
      this.#saveColorDocked
    );
    this.#consoleFeatures.unregister();
    this.preview?.dispose();
    this.#scope.dispose();
    this.tabs.dispose();
  }

  readonly #saveColorDocked = (event: CustomEvent<boolean>): void => {
    kStorage.set(
      kColorDockedStorageKey,
      String(event.detail)
    );
  };

  readonly #activatePreferences = (): void => {
    const canvas = this.panel.canvasManager;
    if (canvas) {
      this.#preferences.activate(canvas);
    }
  };
}

function selectStarterRegion(
  canvas: PixelArtCanvas
): void {
  const [existingRegion] = canvas.uv.regions;

  const region = existingRegion ?? canvas.uv.create({
    id: kStarterRegionId,
    name: "cube 0",
    width: kStarterRegionSize,
    height: kStarterRegionSize
  });
  canvas.uv.select(region.id);
}
