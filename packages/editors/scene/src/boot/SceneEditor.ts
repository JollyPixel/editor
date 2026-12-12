// Import Third-party Dependencies
import {
  ENVIRONMENT_ASSET,
  environmentOpener,
  type EnvironmentDocument
} from "@jolly-pixel/asset.environment/client";
import {
  ENVIRONMENT_CAPABILITY_TABLE,
  EnvironmentEdits
} from "@jolly-pixel/editor.environment";
import {
  SCENE_KIND,
  sceneDocumentKind,
  type SceneDocument
} from "@jolly-pixel/asset.scene/client";
import {
  EditorRuntime,
  followKeyBindings,
  type AssetLease,
  type EditorSession,
  type HostLogger,
  type RuntimeEditorContext
} from "@jolly-pixel/editor.host";
import { contributedScenePackages } from "@jolly-pixel/editor.host/scene";
import { type Runtime, BakedRoomEnvironment } from "@jolly-pixel/backend.three";
import { Teardown } from "@jolly-pixel/utils";
import contributions from "virtual:jolly-pixel/contributions/scene";

// Import Internal Dependencies
import {
  SCENE_CAPABILITY_TABLE,
  SceneAccess
} from "../access/SceneAccess.ts";
import {
  BUILT_IN_COMPONENTS,
  BUILT_IN_PACKAGE
} from "../components/builtIn/package.ts";
import { SceneComponents } from "../components/SceneComponents.ts";
import type { SceneEditing } from "../editing/SceneEditing.ts";
import { SessionAssetSlots } from "../editing/SessionAssetSlots.ts";
import type { LinkedEnvironmentOptions } from "../features/environment/LinkedEnvironment.ts";
import { SCENE_KEYBINDINGS } from "../preferences.ts";
import { LayerNamesStore } from "../state/LayerNamesStore.ts";
import type { SceneLease } from "../scene/PrefabScenes.ts";
import { SceneEditorScene } from "../scene/SceneEditorScene.ts";
import { PresenceStore } from "../state/PresenceStore.ts";
import { EditorShell } from "./EditorShell.ts";

// CONSTANTS
const kCanvas = "#scene-viewport canvas";
const kSceneKind = sceneDocumentKind();
const kPerformanceStorageKey = "scene:performance-hud";
const kProjectComponents = new SceneComponents([
  [BUILT_IN_PACKAGE, BUILT_IN_COMPONENTS],
  ...contributedScenePackages(contributions)
]);

export interface SceneEditorParts {
  runtime: Runtime;
  scene: SceneEditorScene;
  editing: SceneEditing;
  session: EditorSession;
  target: AssetLease<SceneDocument>;
  teardown: Teardown;
}

export class SceneEditor {
  static readonly accepts = SCENE_KIND;
  static readonly identity = {
    title: "Join scene"
  };
  static readonly kinds = [kSceneKind, ...kProjectComponents.documentKinds];
  static readonly archive = {
    fallbackName: "scene",
    resetWarning: "Every scene and asset stored in this browser is " +
      "deleted. Export what you want to keep first."
  };

  static createRuntime(
    logger: HostLogger
  ): Promise<EditorRuntime> {
    void BakedRoomEnvironment.load();

    return EditorRuntime.create(kCanvas, {
      overlay: {
        container: "#scene-viewport .runtime-overlay"
      },
      includePerformanceStats: {
        position: "top-right"
      },
      focusCanvas: false,
      viewHelper: true,
      renderer: {
        output: {
          shadows: {}
        }
      },
      logger
    });
  }

  static async mount(
    context: RuntimeEditorContext
  ): Promise<SceneEditor> {
    const {
      session,
      runtime: editorRuntime
    } = context;
    const target = session.targetLease(kSceneKind);
    const teardown = new Teardown();

    try {
      const shell = new EditorShell({ toolbar: context.toolbar });
      teardown.defer(() => shell.dispose());

      const sceneId = target.record.id;
      const assetSlots = new SessionAssetSlots({
        session,
        sceneId,
        descriptors: [...kProjectComponents.descriptors, ENVIRONMENT_ASSET],
        open: context.shell === null ?
          null :
          (assetId, reveal) => context.shell?.openAsset(assetId, reveal)
      });
      const layerNames = new LayerNamesStore();
      context.shell?.onLayerNames((names) => {
        layerNames.names = names;
      }, teardown.signal);
      const scene = new SceneEditorScene({
        sceneId,
        document: target.document,
        room: target.room,
        access: new SceneAccess(context.access.target(SCENE_CAPABILITY_TABLE)),
        openScene: (sceneId) => leaseScene(context, sceneId),
        openEnvironment: environmentEditsOpener(context),
        session,
        components: kProjectComponents,
        assetSlots,
        presence: new PresenceStore(),
        layerNames,
        preferences: context.preferences,
        log: shell.log,
        keyBindings: followKeyBindings(
          context.preferences,
          SCENE_KEYBINDINGS,
          (message) => console.warn(message)
        ),
        keyboardLayout: context.keyboardLayout
      });
      const { sceneManager } = editorRuntime.runtime.world;
      teardown.defer(() => sceneManager.unloadScene(scene));
      await editorRuntime.load(scene);

      const editing = await context.logger.step("scene", () => scene.ready);
      shell.adoptEditing(editing);
      const layout = document.querySelector("jolly-dock-layout");
      if (layout !== null) {
        teardown.defer(editorRuntime.mountPerformancePane({
          target: layout,
          storageKey: kPerformanceStorageKey,
          logger: context.logger
        }));
      }

      return new SceneEditor({
        runtime: editorRuntime.runtime,
        scene,
        editing,
        session,
        target,
        teardown
      });
    }
    catch (error) {
      throw teardown.unwind(error);
    }
  }

  #teardown: Teardown;

  readonly ready: Promise<void>;
  readonly runtime: Runtime;
  readonly scene: SceneEditorScene;
  readonly editing: SceneEditing;
  readonly session: EditorSession;

  constructor(
    parts: SceneEditorParts
  ) {
    this.runtime = parts.runtime;
    this.scene = parts.scene;
    this.editing = parts.editing;
    this.session = parts.session;
    this.#teardown = parts.teardown;
    this.ready = parts.target.ready;
  }

  dispose(): void {
    this.#teardown.run();
  }
}

function leaseScene(
  context: RuntimeEditorContext,
  sceneId: string
): SceneLease {
  const lease = context.session.assets.open(kSceneKind, sceneId);
  const grants = context.access.follow(lease.room, SCENE_CAPABILITY_TABLE);

  return {
    document: lease.document,
    ready: lease.ready,
    access: new SceneAccess(grants),
    release: () => {
      grants.dispose();
      lease.release();
    }
  };
}

function environmentEditsOpener(
  context: RuntimeEditorContext
): LinkedEnvironmentOptions["open"] {
  const open = environmentOpener<AssetLease<EnvironmentDocument>>(context.session);

  return (assetId) => {
    const lease = open(assetId);
    if (lease === null) {
      return null;
    }

    const grants = context.access.follow(lease.room, ENVIRONMENT_CAPABILITY_TABLE);
    const edits = new EnvironmentEdits(lease.document, grants);

    return {
      document: lease.document,
      edits,
      ready: lease.ready,
      release: () => {
        edits.dispose();
        grants.dispose();
        lease.release();
      }
    };
  };
}
