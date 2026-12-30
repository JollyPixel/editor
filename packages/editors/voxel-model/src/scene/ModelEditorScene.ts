// Import Third-party Dependencies
import {
  EDITOR_LENS,
  followCameraPreferences
} from "@jolly-pixel/editor.host/viewport";
import { Systems } from "@jolly-pixel/ecs";
import {
  CameraComponent,
  OrbitFlyControls,
  type BakedRoomEnvironment
} from "@jolly-pixel/backend.three";
import {
  ShortcutLabels,
  type KeyBindingSettings,
  type KeyboardLayoutStore
} from "@jolly-pixel/controls";
import type { PixelDocument } from "@jolly-pixel/pixel-draw.renderer";
import { registerPixelHistory } from "@jolly-pixel/asset.pixel-art/client";
import type { Preferences } from "@jolly-pixel/preferences";
import {
  DocumentTheme,
  type FieldLockSource
} from "@jolly-pixel/ui";
import type {
  EditorAccess,
  EditorArchives
} from "@jolly-pixel/editor.host";
import {
  PreviewEnvironment,
  type PreviewEnvironmentOptions
} from "@jolly-pixel/asset.environment/client";
import type {
  ModelDocument,
  VoxelModelRoom
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { ModelHierarchy } from "../model/index.ts";
import {
  ModelCollaboration,
  mirrorView
} from "../collaboration/index.ts";
import {
  BlockSelectionStore,
  MaterialFocusStore,
  MaterialPreviews,
  TabStore,
  isLit,
  type AnimationFocusStore,
  type PresenceStore,
  type ViewSettingsStore
} from "../state/index.ts";
import { BlockBatch } from "./blocks/BlockBatch.ts";
import { ModelBlocks } from "./blocks/index.ts";
import { ViewLighting } from "./ViewLighting.ts";
import { ViewGlow } from "./ViewGlow.ts";
import { ViewportRenderer } from "./ViewportRenderer.ts";
import {
  BlockPicker,
  HighlightBridge,
  selectionShortcuts
} from "../features/selection/index.ts";
import { BlockTextures } from "../features/texture/index.ts";
import {
  TransformGizmo,
  TransformSnapping,
  TransformTool,
  restTarget,
  transformShortcuts,
  type TransformLock
} from "../features/transform/index.ts";
import { hierarchyShortcuts } from "../features/hierarchy/hierarchyShortcuts.ts";
import { BlockFraming } from "../features/view/BlockFraming.ts";
import { viewShortcuts } from "../features/view/viewShortcuts.ts";
import {
  ReferenceImages,
  type ReferenceAssets
} from "../features/reference/ReferenceImages.ts";
import { ReferenceBackdrop } from "../features/reference/ReferenceBackdrop.ts";
import {
  ActiveHistory,
  createEditorHistory,
  historyShortcuts,
  type EditorHistory
} from "../features/history/index.ts";
import {
  ANIMATION_SET_DEPENDENCY,
  animationShortcuts,
  createAnimation,
  type AnimationKeyer,
  type AnimationLibrary,
  type AnimationSession,
  type AnimationSetSource,
  type ClipRemovalFocus,
  type KeyEditor
} from "../features/animation/index.ts";
import { createModelGrid } from "./modelGrid.ts";
import { SceneWaker } from "./SceneWaker.ts";
import {
  MODEL_CAPABILITY_TABLE,
  type ModelGrants
} from "../access/ModelAccess.ts";
import type { ModelAction } from "../keybindings/modelActions.ts";

// CONSTANTS

export interface ModelEditorSceneOptions {
  room: VoxelModelRoom;
  document: ModelDocument;
  presence: PresenceStore;
  pixels: PixelDocument;
  animationSets: AnimationSetSource;
  referenceAssets: ReferenceAssets;
  access: Pick<EditorAccess, "target">;
  archives: EditorArchives;
  view: ViewSettingsStore;
  environments: PreviewEnvironmentOptions;
  roomEnvironment: BakedRoomEnvironment | null;
  preferences: Preferences;
  keyBindings: KeyBindingSettings<ModelAction>;
  keyboardLayout: KeyboardLayoutStore;
}

export interface ModelEditing {
  access: ModelGrants;
  archives: EditorArchives;
  document: ModelDocument;
  history: EditorHistory;
  activeHistory: ActiveHistory;
  tab: TabStore;
  animations: AnimationLibrary;
  animationFocus: AnimationFocusStore;
  clipRemoval: ClipRemovalFocus;
  animationSession: AnimationSession;
  keyEditor: KeyEditor;
  keyer: AnimationKeyer;
  blocks: ModelBlocks;
  selection: BlockSelectionStore;
  materialFocus: MaterialFocusStore;
  hierarchy: ModelHierarchy;
  textures: BlockTextures;
  gizmo: TransformGizmo;
  tool: TransformTool;
  snapping: TransformSnapping;
  lock: TransformLock;
  presence: PresenceStore;
  fields: FieldLockSource;
  previews: MaterialPreviews;
  view: ViewSettingsStore;
  environment: PreviewEnvironment;
  shortcuts: ShortcutLabels<ModelAction>;
  framing: BlockFraming;
  reference: ReferenceImages;
  teleportToPeer(clientId: string): void;
}

export class ModelEditorScene extends Systems.Scene {
  #options: ModelEditorSceneOptions;
  #editing = Promise.withResolvers<ModelEditing>();
  #disposables: Array<() => void> = [];
  #viewport: ViewportRenderer | null = null;

  get ready(): Promise<ModelEditing> {
    return this.#editing.promise;
  }

  constructor(
    options: ModelEditorSceneOptions
  ) {
    super("model-editor");
    this.#options = options;
  }

  override awake(): void {
    const {
      room,
      document,
      presence,
      pixels,
      view
    } = this.#options;

    const scene = this.world.sceneManager.graph.scene;
    const grid = createModelGrid();
    scene.add(grid);

    const flyControls = this.world
      .createActor("camera")
      .addComponent(CameraComponent, EDITOR_LENS)
      .addComponentAndGet(OrbitFlyControls, {
        focusMode: "elastic",
        position: { x: 0, y: 1, z: 5 },
        pivotPosition: { x: 0, y: 2, z: 0 },
        pitch: -0.3,
        moveSpeed: 6,
        minMoveSpeed: 1,
        maxMoveSpeed: 60,
        scrollSpeed: 1,
        maxPivotDistance: 20,
        initialTrailDistance: 12
      });
    this.#disposables.push(followCameraPreferences(
      flyControls,
      this.#options.preferences
    ));

    const access = this.#options.access.target(MODEL_CAPABILITY_TABLE);
    const history = createEditorHistory({ document });
    const unregisterPixels = registerPixelHistory(history, pixels, { scope: "texture" });
    const tab = new TabStore();
    const selection = new BlockSelectionStore();
    const materialFocus = new MaterialFocusStore();
    const previews = new MaterialPreviews();
    const blocks = new ModelBlocks({
      document,
      scene,
      selection,
      previews
    });
    const animation = createAnimation({
      access,
      document,
      history,
      tab,
      presence,
      source: this.#options.animationSets,
      blocks,
      requestFrame: () => this.world.invalidate()
    });
    const {
      animations,
      animationFocus,
      clipRemoval,
      animationSession,
      keyEditor,
      keyer
    } = animation;
    const activeHistory = new ActiveHistory({
      history,
      tab,
      animate: animation.historyFocus,
      access
    });

    const pageTheme = new DocumentTheme();
    const environment = new PreviewEnvironment(this.#options.environments);
    const lighting = new ViewLighting({
      world: this.world,
      view,
      room: this.#options.roomEnvironment,
      preview: environment,
      casters: () => blocks.visibleMeshes(),
      theme: pageTheme.mode
    });
    const unfollowLit = view.follow((settings) => {
      blocks.lit = isLit(settings);
      grid.visible = settings.grid;
    });

    const textures = new BlockTextures({
      pixels,
      document,
      blocks,
      selection,
      access,
      requestFrame: () => this.world.invalidate()
    });
    const collaboration = new ModelCollaboration({
      room,
      document,
      blocks,
      selection,
      materialFocus,
      previews,
      presence,
      animate: {
        session: animationSession,
        keyEditor,
        liveView: animation.liveView
      },
      world: this.world,
      camera: flyControls.camera.projection.requirePerspective(),
      teleport: (pose) => flyControls.teleport(pose)
    });
    const hierarchy = new ModelHierarchy({
      document,
      edits: animation.hierarchyEdits,
      textureSize: () => pixels.size(),
      poses: blocks,
      access,
      locks: collaboration.lock
    });
    const rest = restTarget({ hierarchy, lock: collaboration.lock, access });
    const tool = new TransformTool(rest);
    const releaseViewMirror = mirrorView({
      room,
      tab,
      tool,
      selection,
      blocks,
      materialFocus,
      animationFocus
    });
    const snapping = new TransformSnapping({
      preferences: this.#options.preferences,
      tool
    });
    const gizmo = new TransformGizmo({
      flyControls,
      canvas: this.world.renderer.canvas,
      scene,
      blocks,
      selection,
      lock: collaboration.lock,
      live: collaboration.live,
      tool,
      snapping
    });
    this.world
      .createActor("block-picker")
      .addComponentAndGet(BlockPicker, {
        flyControls,
        blocks,
        selection,
        gizmo
      });

    const framing = new BlockFraming({
      flyControls,
      blocks,
      selection
    });

    const reference = new ReferenceImages({
      document,
      access,
      assets: this.#options.referenceAssets
    });
    const referenceBackdrop = new ReferenceBackdrop({
      scene,
      images: reference,
      requestFrame: () => this.world.invalidate()
    });

    const viewport = new ViewportRenderer(flyControls.camera);
    this.#viewport = viewport;
    const highlight = new HighlightBridge({
      renderer: this.world.renderer.source,
      scene,
      camera: flyControls.camera.threeCamera,
      blocks,
      selection,
      presence
    });
    const unfollowHighlights = view.follow((settings) => {
      highlight.shown = settings.highlights;
    });
    const batch = new BlockBatch(scene);
    viewport.addPreDrawStep(() => batch.update(blocks.values(), selection.selected));
    viewport.addPreDrawStep(highlight.update);
    viewport.addPreDrawStep(lighting.shadow.update);
    function invalidateShadow(): void {
      lighting.shadow.invalidate();
    }
    this.world.renderer.on("compiled", invalidateShadow);
    const glow = new ViewGlow({
      target: viewport,
      view,
      glows: () => blocks.glows
    });
    viewport.addPreDrawStep(glow.update);
    const waker = new SceneWaker({
      document,
      previews,
      pixels,
      presence,
      lock: collaboration.lock,
      view,
      requestFrame: () => this.world.invalidate()
    });
    this.#disposables.push(
      animationSession.subscribe("active", (active) => {
        tool.use(active ? keyer : rest);
      }),
      access.subscribe("change", () => tool.emit("change")),
      document.subscribe("change", ({ command }) => {
        if (command.action === "node-lock-changed" || command.action === "node-moved") {
          tool.emit("change");
        }
      }),
      document.subscribe("reset", () => tool.emit("change")),
      pageTheme.follow((theme) => {
        lighting.theme = theme;
        this.world.invalidate();
      }),
      this.#options.archives.acceptDependency(ANIMATION_SET_DEPENDENCY, ({ id }) => {
        if (animations.link(id)) {
          animationFocus.focusSet(id);
        }
      }),
      this.#options.keyBindings.bind(this.world.input.keyboard, {
        ...historyShortcuts({ history: activeHistory }),
        ...animationShortcuts({ keyer, selection }),
        ...hierarchyShortcuts({
          hierarchy,
          tree: document.tree,
          selection,
          tab
        }),
        ...transformShortcuts({ tool, snapping }),
        ...selectionShortcuts({ selection }),
        ...viewShortcuts({ framing })
      }),
      () => animation.dispose(),
      () => referenceBackdrop.dispose(),
      () => reference.dispose(),
      () => waker.dispose(),
      () => this.world.renderer.removeRenderComponent(viewport),
      () => glow.dispose(),
      unfollowHighlights,
      () => highlight.dispose(),
      () => gizmo.dispose(),
      releaseViewMirror,
      () => collaboration.dispose(),
      () => textures.dispose(),
      () => lighting.dispose(),
      () => environment.dispose(),
      () => this.world.renderer.off("compiled", invalidateShadow),
      unfollowLit,
      () => batch.dispose(),
      () => blocks.dispose(),
      () => activeHistory.dispose(),
      () => unregisterPixels(),
      () => history.dispose()
    );

    this.#editing.resolve({
      access,
      archives: this.#options.archives,
      document,
      history,
      activeHistory,
      tab,
      animations,
      animationFocus,
      clipRemoval,
      animationSession,
      keyEditor,
      keyer,
      blocks,
      selection,
      materialFocus,
      hierarchy,
      textures,
      gizmo,
      tool,
      snapping,
      lock: collaboration.lock,
      presence,
      fields: collaboration.fields,
      previews,
      view,
      environment,
      shortcuts: new ShortcutLabels(
        this.#options.keyboardLayout,
        this.#options.keyBindings
      ),
      framing,
      reference,
      teleportToPeer: (clientId) => collaboration.frustums.teleportTo(clientId)
    });
  }

  override start(): void {
    this.#viewport?.replaceCamera(this.world.renderer);
  }

  override destroy(): void {
    for (const dispose of this.#disposables.splice(0)) {
      dispose();
    }
    this.#editing.reject(
      new Error("The model editor scene was destroyed before it awoke.")
    );
  }
}
