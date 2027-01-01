// Import Third-party Dependencies
import {
  defineKeyBindings,
  definePreferences,
  type PreferenceValues
} from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { SCENE_KEY_BINDINGS } from "./keybindings/sceneActions.ts";

export const SCENE_PREFERENCES = definePreferences({
  name: "scene",
  label: "Scene",
  fields: {
    grid: {
      type: "boolean",
      label: "Grid",
      group: "View",
      default: true
    },
    axes: {
      type: "boolean",
      label: "Axes",
      group: "View",
      default: true
    },
    colliders: {
      type: "boolean",
      label: "Colliders",
      group: "View",
      default: true
    },
    helpers: {
      type: "boolean",
      label: "Helpers",
      group: "View",
      description: "Icons, frustums, ranges and audio zones",
      default: true
    },
    preview: {
      type: "boolean",
      label: "Preview scripts",
      group: "View",
      description: "Run the behaviors marked @EditorPreview in the viewport",
      default: true
    },
    highlights: {
      type: "boolean",
      label: "Selection highlights",
      group: "View",
      description: "Highlight your selected actors",
      default: true
    },
    xray: {
      type: "boolean",
      label: "X-ray selection",
      group: "View",
      description: "Show selection highlights through other objects",
      default: false
    },
    bounds: {
      type: "boolean",
      label: "Selection bounds",
      group: "View",
      description: "Box selected actors instead of outlining them",
      default: false
    },
    gizmoSize: {
      type: "range",
      label: "Size",
      group: "Gizmo",
      description: "Pixels",
      min: 32,
      max: 160,
      step: 4,
      default: 64
    },
    snap: {
      type: "boolean",
      label: "Snap",
      group: "Snapping",
      description: "Hold Alt while dragging to move freely",
      default: false
    },
    snapTo: {
      type: "enum",
      label: "Snap to",
      group: "Snapping",
      description: "Corner-origin content keeps its corner on grid lines",
      options: [
        {
          value: "cells",
          label: "Cell centers"
        },
        {
          value: "lines",
          label: "Grid lines"
        }
      ],
      default: "cells"
    },
    snapMove: {
      type: "range",
      label: "Move step",
      group: "Snapping",
      description: "World units; positions land on multiples of it",
      min: 0.05,
      max: 10,
      step: 0.05,
      default: 1
    },
    snapRotate: {
      type: "range",
      label: "Rotate step",
      group: "Snapping",
      description: "Degrees; angles land on multiples of it",
      min: 1,
      max: 90,
      step: 1,
      default: 15
    },
    snapScale: {
      type: "range",
      label: "Scale step",
      group: "Snapping",
      min: 0.05,
      max: 2,
      step: 0.05,
      default: 0.1
    }
  }
});

export type ScenePreferences = PreferenceValues<
  typeof SCENE_PREFERENCES.fields
>;

export const SCENE_KEYBINDINGS = defineKeyBindings({
  name: "scene-keybindings",
  label: "Scene",
  defaults: SCENE_KEY_BINDINGS,
  actions: {
    "edit.undo": {
      label: "Undo",
      group: "Editing"
    },
    "edit.redo": {
      label: "Redo",
      group: "Editing"
    },
    "edit.duplicate": {
      label: "Duplicate the selection",
      group: "Editing"
    },
    "edit.delete": {
      label: "Delete the selection",
      group: "Editing"
    },
    "edit.dropToGround": {
      label: "Drop the selection to the ground",
      group: "Editing"
    },
    "edit.deselect": {
      label: "Clear the selection",
      group: "Editing"
    },
    "gizmo.translate": {
      label: "Move",
      group: "Gizmo"
    },
    "gizmo.rotate": {
      label: "Rotate",
      group: "Gizmo"
    },
    "gizmo.scale": {
      label: "Scale",
      group: "Gizmo"
    },
    "gizmo.space": {
      label: "Toggle local and world axes",
      group: "Gizmo"
    },
    "gizmo.snap": {
      label: "Toggle snapping",
      group: "Gizmo"
    },
    "view.hideOverlays": {
      label: "Hide overlays while held",
      group: "View"
    },
    "view.frame": {
      label: "Frame the selection",
      group: "View"
    }
  }
});

export default [SCENE_PREFERENCES, SCENE_KEYBINDINGS];
