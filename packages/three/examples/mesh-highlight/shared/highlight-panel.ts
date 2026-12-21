// Import Third-party Dependencies
import type { Pane } from "@jolly-pixel/ui/facade";

// Import Internal Dependencies
import {
  type MeshHighlightMode,
  MeshHighlight
} from "../../../src/index.ts";
import { toHex } from "./selectables.ts";

// CONSTANTS
const kModeOptions: Record<string, MeshHighlightMode> = {
  outline: "outline",
  "highlight (blur)": "highlight",
  "highlight (JFA)": "highlightJfa"
};
const kOpacityRange = { min: 0, max: 1, step: 0.05 };
const kMaxDistance = 30;

export interface HighlightPeerPanelOptions {
  pane: Pane;
  highlight: MeshHighlight;
  boundingBox?: boolean;
}

export function bindHighlightAndPeerPanel(
  options: HighlightPeerPanelOptions
): void {
  const { pane, highlight, boundingBox = false } = options;
  const { appearance, visibility } = highlight;
  const settings = {
    selected: { color: toHex(appearance.selected.color) },
    hovered: {
      color: toHex(appearance.hovered.color),
      opacity: appearance.hovered.opacity
    },
    bounds: { ...appearance.bounds },
    outline: { ...appearance.outline },
    highlight: { ...appearance.highlight },
    highlightJfa: { ...appearance.highlightJfa },
    xray: appearance.xray
  };

  function configure(): void {
    highlight.configure(settings);
  }

  const highlightFolder = pane.addFolder({ title: "Selection" });
  highlightFolder.addNote({
    description: "MeshHighlight owns local and peer rendering, including mode changes."
  });
  highlightFolder.addBinding(highlight, "mode", { options: kModeOptions });
  highlightFolder.addBindings(settings.selected, {
    color: { label: "selected" }
  }, configure);
  highlightFolder.addBindings(settings.hovered, {
    color: { label: "hover" },
    opacity: { label: "hover opacity", ...kOpacityRange }
  }, configure);
  if (boundingBox) {
    highlightFolder.addBindings(settings.bounds, {
      fillOpacity: { label: "group opacity", ...kOpacityRange }
    }, configure);
  }
  const outlineOnly = [
    highlightFolder.addBindings(settings.outline, {
      linewidth: { label: "outline width", min: 1, max: 10, step: 1 }
    }, configure).linewidth,
    highlightFolder.addBindings(settings, {
      xray: { label: "x-ray" }
    }, configure).xray
  ];

  const peerFolder = pane.addFolder({ title: "Peer rendering" });
  peerFolder.addNote({
    description: "Your own selection wins silhouette overlaps in both highlight modes."
  });
  const blurOnly = Object.values(peerFolder.addBindings(settings.highlight, {
    edgeThickness: { label: "edge thickness", min: 1, max: 10, step: 1 }
  }, configure));
  const jfaOnly = Object.values(peerFolder.addBindings(settings.highlightJfa, {
    ringThickness: { label: "ring thickness (px)", min: 1, max: 10, step: 1 },
    borderThickness: { label: "border thickness (px)", min: 0, max: 10, step: 1 },
    isolatedFillOpacity: { label: "hover fill opacity", ...kOpacityRange }
  }, configure));

  const peerVisibilityFolder = pane.addFolder({ title: "Peer visibility" });
  peerVisibilityFolder.addBinding(highlight.chips, "enabled", { label: "peer chips" });
  if (visibility !== null) {
    visibility.maxDistance = kMaxDistance;
    peerVisibilityFolder.addNote({
      description: "Skips remote indicators that are distant or outside the camera frustum."
    });
    peerVisibilityFolder.addBinding(visibility, "maxDistance", {
      label: "max distance",
      min: 0,
      max: kMaxDistance,
      step: 1
    });
  }

  function showModeFields(): void {
    const { mode } = highlight;
    peerFolder.hidden = mode === "outline";
    for (const [items, visible] of [
      [outlineOnly, mode === "outline"],
      [blurOnly, mode === "highlight"],
      [jfaOnly, mode === "highlightJfa"]
    ] as const) {
      for (const item of items) {
        item.hidden = !visible;
      }
    }
  }

  highlight.addEventListener("techniqueChange", showModeFields);
  showModeFields();
}
