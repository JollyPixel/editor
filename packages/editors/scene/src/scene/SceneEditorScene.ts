// Import Third-party Dependencies
import {
  EDITOR_LENS,
  followCameraPreferences
} from "@jolly-pixel/editor.host/viewport";
import {
  Systems
} from "@jolly-pixel/ecs";
import {
  bindOrbitFocus,
  CameraComponent,
  OrbitFlyControls
} from "@jolly-pixel/backend.three";
import {
  ShortcutLabels,
  type KeyBindingSettings,
  type KeyboardLayoutStore
} from "@jolly-pixel/controls";
import type {
  SceneDocument,
  SceneRoom
} from "@jolly-pixel/asset.scene/client";
import type { SceneAssetContext } from "@jolly-pixel/asset.scene/contract";
import { Teardown } from "@jolly-pixel/utils";
import type { Preferences } from "@jolly-pixel/preferences";
import { Group } from "three";
import { Grid } from "@jolly-pixel/three";
import type { LogQueue } from "@jolly-pixel/ui";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { SceneAccess } from "../access/SceneAccess.ts";
import { SceneBinding } from "./SceneBinding.ts";
import { EditAssets } from "./EditAssets.ts";
import {
  PrefabScenes,
  type SceneLeaser
} from "./PrefabScenes.ts";
import type { SceneComponents } from "../components/SceneComponents.ts";
import { SceneCollaboration } from "../collaboration/SceneCollaboration.ts";
import { ActorWrites } from "../editing/ActorWrites.ts";
import { InstanceOverrides } from "../editing/InstanceOverrides.ts";
import { SceneActions } from "../editing/SceneActions.ts";
import { SceneClipboard } from "../editing/SceneClipboard.ts";
import { TemplateActions } from "../editing/TemplateActions.ts";
import type {
  SceneAssetSlots,
  SceneEditing
} from "../editing/SceneEditing.ts";
import {
  LinkedEnvironment,
  type LinkedEnvironmentOptions
} from "../features/environment/LinkedEnvironment.ts";
import {
  createSceneHistory,
  type SceneHistory
} from "../features/history/sceneHistory.ts";
import { ActorMover } from "../features/viewport/ActorMover.ts";
import { PointHandles } from "../features/viewport/PointHandles.ts";
import { ColliderHandles } from "../features/viewport/ColliderHandles.ts";
import { AnchorMarkers } from "../features/viewport/overlays/AnchorMarkers.ts";
import { followGridPreferences } from "../features/viewport/followGridPreferences.ts";
import { GizmoSettings } from "../features/viewport/transform/GizmoSettings.ts";
import { SceneGizmo } from "../features/viewport/transform/SceneGizmo.ts";
import { ScenePreview } from "../features/preview/ScenePreview.ts";
import { OverlayShortcut } from "../features/viewport/overlays/OverlayShortcut.ts";
import { SceneHelpers } from "../features/viewport/overlays/SceneHelpers.ts";
import { SelectionHighlight } from "../features/viewport/overlays/SelectionHighlight.ts";
import { ViewportClick } from "../features/viewport/ViewportClick.ts";
import type { SceneAction } from "../keybindings/sceneActions.ts";
import { bindClipboardEvents } from "../keybindings/bindClipboardEvents.ts";
import { sceneShortcuts } from "../keybindings/sceneShortcuts.ts";
import type { AnchorPicksEvents } from "../state/AnchorPicks.ts";
import type { LayerNamesStore } from "../state/LayerNamesStore.ts";
import type { PresenceStore } from "../state/PresenceStore.ts";
import { SceneDraft } from "../state/SceneDraft.ts";
import { SelectionStore } from "../state/SelectionStore.ts";
import { TemplateIsolation } from "../state/TemplateIsolation.ts";
import { TemplateLibraries } from "./TemplateLibraries.ts";

// CONSTANTS
const kPivotMessage = "Camera switched to pivot";
const kFreeFlyMessage = "Camera switched to free fly";
const kCameraPreset = {
  focusMode: "lock",
  position: { x: 6, y: 5, z: 10 },
  pitch: -0.35,
  yaw: 0.5,
  moveSpeed: 8,
  minMoveSpeed: 1,
  maxMoveSpeed: 120,
  maxPivotDistance: 100
} as const;
const kFraming = {
  margin: 1.4,
  minDistance: 2
} as const;

export interface SceneEditorSceneOptions {
  sceneId: string;
  document: SceneDocument;
  room: SceneRoom;
  access: SceneAccess;
  openScene: SceneLeaser;
  openEnvironment: LinkedEnvironmentOptions["open"];
  session: SceneAssetContext;
  components: SceneComponents;
  assetSlots: SceneAssetSlots;
  presence: PresenceStore;
  layerNames: LayerNamesStore;
  preferences: Preferences;
  log: Pick<LogQueue, "push">;
  keyBindings: KeyBindingSettings<SceneAction>;
  keyboardLayout: KeyboardLayoutStore;
}

export class SceneEditorScene extends Systems.Scene {
  #options: SceneEditorSceneOptions;
  #editing = Promise.withResolvers<SceneEditing>();
  #teardown = new Teardown();
  #history: SceneHistory;
  #environment: LinkedEnvironment;

  constructor(
    options: SceneEditorSceneOptions
  ) {
    super("scene-editor");
    this.#options = options;
    this.#history = createSceneHistory(options.document);
    this.#environment = new LinkedEnvironment({
      open: options.openEnvironment,
      history: this.#history
    });
    this.#teardown.defer(() => {
      this.#environment.dispose();
      this.#history.dispose();
    });
  }

  get ready(): Promise<SceneEditing> {
    return this.#editing.promise;
  }

  override async prepare(): Promise<void> {
    this.#environment.link(this.#options.document.tree.environment);
    await this.#environment.ready;
  }

  override awake(): void {
    const {
      document,
      room,
      access,
      presence,
      components,
      assetSlots
    } = this.#options;
    const { world } = this;
    const teardown = this.#teardown;
    const scene = world.sceneManager.graph.scene;
    const grid = new Grid({
      cell: { size: 1 },
      section: { size: 10 }
    });
    const overlays = new Group();
    overlays.add(grid);
    scene.add(overlays);
    teardown.defer(() => {
      overlays.removeFromParent();
      grid.dispose();
    });

    const flyControls = world
      .createActor("editor-camera")
      .addComponent(CameraComponent, EDITOR_LENS)
      .addComponentAndGet(OrbitFlyControls, kCameraPreset);
    const shown = world.sceneManager.graph.createEnvironment(world);
    teardown.defer(() => shown.dispose());
    const showEnvironment = (): void => {
      shown.apply(this.#environment.file);
      world.invalidate();
    };
    showEnvironment();
    teardown.defer(this.#environment.subscribe("change", showEnvironment));
    const assets = new EditAssets({
      components,
      session: this.#options.session,
      slots: assetSlots,
      log: this.#options.log
    });
    teardown.defer(() => assets.dispose());
    const prefabs = new PrefabScenes(this.#options.openScene);
    teardown.defer(() => prefabs.dispose());
    const isolation = new TemplateIsolation(document);
    teardown.defer(() => isolation.dispose());
    const libraries = new TemplateLibraries({ document, prefabs });
    teardown.defer(() => libraries.dispose());
    const preview = new ScenePreview(this.#options.preferences);
    teardown.defer(() => preview.dispose());
    const binding = new SceneBinding({
      world,
      document,
      components: components.createDefinitions(),
      assets,
      environment: this.#environment,
      prefabs,
      isolation,
      preview,
      sceneId: this.#options.sceneId
    });
    teardown.defer(() => binding.dispose());
    function recordDraw(): void {
      highlight.drawSilhouettes();
      binding.recordFrame(world.renderer.source.info.render.drawCalls);
    }
    function showSources(): void {
      world.sceneManager.graph.batches.showSources();
    }
    world.renderer.on("draw", recordDraw);
    world.on("afterUpdate", showSources);
    teardown.defer(() => {
      world.renderer.off("draw", recordDraw);
      world.off("afterUpdate", showSources);
    });
    teardown.defer(assets.subscribe("loaded", (assetId) => binding.refreshAsset(assetId)));
    teardown.defer(bindOrbitFocus(flyControls, world.input.keyboard));
    teardown.defer(flyControls.subscribe("orbit", (orbiting) => {
      this.#options.log.push(orbiting ? kPivotMessage : kFreeFlyMessage);
    }));
    const writes = new ActorWrites(document, access);
    const draft = new SceneDraft({
      document,
      view: binding,
      writes
    });
    teardown.defer(() => draft.dispose());
    const selection = new SelectionStore(document, binding);
    teardown.defer(() => selection.dispose());
    teardown.defer(selection.subscribe("change", () => preview.hold(selection.ids)));
    const actions = new SceneActions({
      document,
      history: this.#history,
      selection,
      components,
      assetSlots,
      assets,
      live: binding,
      access
    });
    const templates = new TemplateActions({
      document,
      history: this.#history,
      selection,
      isolation,
      libraries,
      live: binding,
      assetSlots,
      access
    });
    const clipboard = new SceneClipboard({
      sceneId: this.#options.sceneId,
      document,
      history: this.#history,
      selection,
      isolation,
      live: binding,
      assetSlots,
      access,
      log: this.#options.log,
      system: navigator.clipboard
    });
    teardown.defer(bindClipboardEvents(window, clipboard));
    const gizmo = new GizmoSettings();
    const helpers = world
      .createActor("scene-helpers")
      .addComponentAndGet(SceneHelpers, {
        overlays,
        binding,
        preferences: this.#options.preferences,
        selection
      });
    const highlight = world
      .createActor("selection-highlight")
      .addComponentAndGet(SelectionHighlight, {
        helpers,
        renderer: world.renderer.source,
        camera: flyControls.camera.threeCamera,
        binding,
        selection,
        presence,
        preferences: this.#options.preferences
      });
    const sceneGizmo = new SceneGizmo({
      flyControls,
      canvas: world.renderer.canvas,
      scene: overlays,
      binding,
      document,
      draft: draft.transforms,
      selection,
      settings: gizmo,
      preferences: this.#options.preferences,
      components,
      access,
      writes
    });
    teardown.defer(() => sceneGizmo.dispose());
    const mover = new ActorMover({
      flyControls,
      scene,
      binding,
      document,
      draft: draft.transforms,
      selection,
      preferences: this.#options.preferences,
      components,
      writes
    });
    teardown.defer(() => mover.dispose());
    const pointHandles = world
      .createActor("point-handles")
      .addComponentAndGet(PointHandles, {
        overlays,
        flyControls,
        binding,
        document,
        draft,
        selection,
        preferences: this.#options.preferences,
        access,
        components,
        assets
      });
    const colliderHandles = world
      .createActor("collider-handles")
      .addComponentAndGet(ColliderHandles, {
        overlays,
        flyControls,
        binding,
        document,
        draft,
        selection,
        preferences: this.#options.preferences,
        access
      });
    const anchorMarkers = world
      .createActor("anchor-markers")
      .addComponentAndGet(AnchorMarkers, {
        overlays,
        live: binding,
        selection
      });
    const anchorPicks = new Emitter<AnchorPicksEvents>();
    world
      .createActor("viewport-click")
      .addComponent(ViewportClick, {
        flyControls,
        targets: binding,
        locks: document.tree,
        points: pointHandles,
        anchors: anchorMarkers,
        anchorPicks,
        selection,
        mover,
        tools: [sceneGizmo, colliderHandles, pointHandles]
      });
    const collaboration = new SceneCollaboration({
      room,
      document,
      world,
      camera: flyControls.camera.projection.requirePerspective(),
      teleport: (pose) => flyControls.teleport(pose),
      selection,
      presence,
      gizmo
    });
    teardown.defer(() => collaboration.dispose());

    function frameSelection(): void {
      const bounds = binding.worldBounds(selection.ids);
      if (!bounds.isEmpty()) {
        flyControls.frame(bounds, kFraming);
      }
    }
    function invalidate(): void {
      world.invalidate();
    }
    teardown.defer(selection.subscribe("change", invalidate));
    teardown.defer(followCameraPreferences(flyControls, this.#options.preferences));
    teardown.defer(followGridPreferences(
      grid,
      this.#options.preferences,
      invalidate
    ));
    const shortcut = new OverlayShortcut((visible) => {
      overlays.visible = visible;
      highlight.visible = visible;
      colliderHandles.refreshOutlines();
    });
    teardown.defer(shortcut.restore);
    teardown.defer(this.#options.keyBindings.bind(
      world.input.keyboard,
      sceneShortcuts({
        actions,
        gizmo,
        preferences: this.#options.preferences,
        mover,
        selection,
        hideOverlays: shortcut.hold,
        frameSelection
      })
    ));

    this.#editing.resolve({
      document,
      access,
      live: binding,
      overrides: new InstanceOverrides({
        document,
        history: this.#history,
        live: binding,
        prefabs,
        access
      }),
      components,
      history: this.#history,
      actions,
      clipboard,
      templates,
      isolation,
      libraries,
      selection,
      anchorPicks,
      presence,
      layerNames: this.#options.layerNames,
      gizmo,
      preview,
      assetSlots,
      assets,
      environment: this.#environment,
      preferences: this.#options.preferences,
      shortcuts: new ShortcutLabels(
        this.#options.keyboardLayout,
        this.#options.keyBindings
      ),
      draft,
      frameSelection,
      teleportToPeer: (clientId) => collaboration.teleportTo(clientId)
    });
  }

  override destroy(): void {
    this.#teardown.run();
    this.#editing.reject(
      new Error("The scene editor scene was destroyed before it awoke.")
    );

    super.destroy();
  }
}
