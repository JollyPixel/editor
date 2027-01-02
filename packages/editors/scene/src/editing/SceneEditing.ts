// Import Third-party Dependencies
import type {
  AssetReferenceData,
  AssetType
} from "@jolly-pixel/asset";
import type {
  SceneActorView,
  SceneComponentView,
  SceneDocument
} from "@jolly-pixel/asset.scene/client";
import type {
  ContentBounds,
  DeclaredMember
} from "@jolly-pixel/asset.scene/contract";
import type { ShortcutLabels } from "@jolly-pixel/controls";
import type { Systems } from "@jolly-pixel/ecs";
import type { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import type { SceneAccess } from "../access/SceneAccess.ts";
import type {
  AssetNaming,
  SceneComponents
} from "../components/SceneComponents.ts";
import type { InstanceOverrides } from "./InstanceOverrides.ts";
import type { SceneActions } from "./SceneActions.ts";
import type { SceneClipboard } from "./SceneClipboard.ts";
import type { TemplateActions } from "./TemplateActions.ts";
import type { LinkedEnvironment } from "../features/environment/LinkedEnvironment.ts";
import type { SceneHistory } from "../features/history/sceneHistory.ts";
import type { ScenePreview } from "../features/preview/ScenePreview.ts";
import type { GizmoSettings } from "../features/viewport/transform/GizmoSettings.ts";
import type { SceneAction } from "../keybindings/sceneActions.ts";
import type { AnchorPicks } from "../state/AnchorPicks.ts";
import type { LayerNamesStore } from "../state/LayerNamesStore.ts";
import type { PresenceStore } from "../state/PresenceStore.ts";
import type { SceneDraft } from "../state/SceneDraft.ts";
import type { SelectionStore } from "../state/SelectionStore.ts";
import type { TemplateIsolation } from "../state/TemplateIsolation.ts";
import type { DrawnMesh } from "../scene/drawnMeshes.ts";
import type { TemplateLibraries } from "../scene/TemplateLibraries.ts";

export interface SceneAssetSlots extends AssetNaming, Systems.LoadableAssets {
  pick(
    type: AssetType<unknown>,
    current: AssetReferenceData | null
  ): Promise<AssetReferenceData | null>;
  pickScene(): Promise<AssetReferenceData | null>;
  canInclude(
    scene: Pick<AssetReferenceData, "id">
  ): boolean;
  open: (
    (reference: AssetReferenceData, reveal?: string) => void
  ) | null;
  subscribe(
    listener: () => void
  ): () => void;
}

export interface SceneEditAssets extends Systems.ComponentAssetResolver {
  gameSignals(
    script: AssetReferenceData
  ): readonly DeclaredMember[] | null;
}

export interface SceneLiveView extends Systems.SceneAnchorsReader {
  components(): IterableIterator<Systems.SceneInstanceComponent>;
  expandedActors(
    instanceId: string
  ): IterableIterator<SceneActorView>;
  expandedActor(
    id: string
  ): SceneActorView | null;
  instanceComponents(
    instanceId: string
  ): IterableIterator<SceneComponentView>;
  instanceActors(
    instanceId: string
  ): IterableIterator<SceneActorView>;
  actorEntry(
    id: string
  ): SceneActorView | null;
  componentEntry(
    id: string
  ): SceneComponentView | null;
  contentBounds(
    actorId: string
  ): ContentBounds | null;
  readonly drawCalls: number | null;
  readonly batchCount: number;
  drawnMeshes(): IterableIterator<DrawnMesh>;
  subscribe(
    event: "anchorsChange" | "actorsChange" | "assetsChange" | "frameChange",
    listener: () => void
  ): () => void;
}

export interface SceneEditing {
  document: SceneDocument;
  access: SceneAccess;
  live: SceneLiveView;
  overrides: InstanceOverrides;
  components: SceneComponents;
  history: SceneHistory;
  actions: SceneActions;
  clipboard: SceneClipboard;
  templates: TemplateActions;
  isolation: TemplateIsolation;
  libraries: TemplateLibraries;
  selection: SelectionStore;
  anchorPicks: AnchorPicks;
  presence: PresenceStore;
  layerNames: LayerNamesStore;
  gizmo: GizmoSettings;
  preview: ScenePreview;
  assetSlots: SceneAssetSlots;
  assets: SceneEditAssets;
  environment: LinkedEnvironment;
  preferences: Preferences;
  shortcuts: ShortcutLabels<SceneAction>;
  draft: SceneDraft;
  frameSelection(): void;
  teleportToPeer(
    clientId: string
  ): void;
}
