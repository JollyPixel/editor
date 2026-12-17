// Import Third-party Dependencies
import {
  PIXEL_ART_KEYBINDINGS,
  PIXEL_ART_PREFERENCES
} from "@jolly-pixel/editor.pixel-art/preferences";
import {
  defineKeyBindings,
  definePreferences,
  type PreferenceValues
} from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { MODEL_KEY_BINDINGS } from "./keybindings/modelActions.ts";

export const VOXEL_MODEL_PREFERENCES = definePreferences({
  name: "voxel-model",
  label: "Voxel model",
  fields: {
    lighting: {
      type: "enum",
      label: "Lighting",
      group: "View",
      options: [
        {
          value: "flat",
          label: "Flat"
        },
        {
          value: "studio",
          label: "Studio"
        },
        {
          value: "day",
          label: "Day"
        },
        {
          value: "night",
          label: "Night"
        }
      ],
      default: "studio"
    },
    keyLight: {
      type: "enum",
      label: "Key light",
      group: "View",
      options: [
        {
          value: "front-left",
          label: "Front left"
        },
        {
          value: "front-right",
          label: "Front right"
        },
        {
          value: "top",
          label: "Top"
        }
      ],
      default: "front-right"
    },
    reflections: {
      type: "boolean",
      label: "Reflections",
      group: "View",
      default: true
    },
    shadows: {
      type: "boolean",
      label: "Shadows",
      group: "View",
      default: false
    },
    glow: {
      type: "boolean",
      label: "Glow",
      group: "View",
      default: true
    },
    grid: {
      type: "boolean",
      label: "Grid",
      group: "View",
      default: true
    },
    highlights: {
      type: "boolean",
      label: "Highlights",
      group: "View",
      default: true
    },
    snap: {
      type: "boolean",
      label: "Snap",
      group: "Snapping",
      description: "Hold Alt while dragging to move freely",
      default: true
    },
    snapAnimate: {
      type: "boolean",
      label: "Snap while animating",
      group: "Snapping",
      description: "Snap the poses keyed in the Animate tab",
      default: false
    },
    snapTo: {
      type: "enum",
      label: "Snap to",
      group: "Snapping",
      description: "Put the sides of a block on the grid, or its pivot",
      options: [
        {
          value: "faces",
          label: "Faces"
        },
        {
          value: "pivot",
          label: "Pivot"
        }
      ],
      default: "faces"
    },
    snapMove: {
      type: "range",
      label: "Move step",
      group: "Snapping",
      description: "World units, for blocks and pivots",
      min: 0.01,
      max: 4,
      step: 0.01,
      default: 0.25
    },
    snapRotate: {
      type: "range",
      label: "Rotate step",
      group: "Snapping",
      description: "Degrees; angles land on multiples of it",
      min: 0.5,
      max: 90,
      step: 0.5,
      default: 15
    },
    snapSize: {
      type: "range",
      label: "Size step",
      group: "Snapping",
      description: "World units",
      min: 0.01,
      max: 4,
      step: 0.01,
      default: 0.25
    },
    snapScale: {
      type: "range",
      label: "Scale step",
      group: "Snapping",
      min: 0.01,
      max: 2,
      step: 0.01,
      default: 0.1
    }
  }
});

export type VoxelModelPreferences = PreferenceValues<
  typeof VOXEL_MODEL_PREFERENCES.fields
>;

export const VOXEL_MODEL_KEYBINDINGS = defineKeyBindings({
  name: "voxel-model-keybindings",
  label: "Voxel model",
  defaults: MODEL_KEY_BINDINGS,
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
      label: "Duplicate the selected block",
      group: "Editing"
    },
    "edit.delete": {
      label: "Delete the selected block",
      group: "Editing"
    },
    "edit.deselect": {
      label: "Clear the selection",
      group: "Editing"
    },
    "transform.pos": {
      label: "Move",
      group: "Transform"
    },
    "transform.angle": {
      label: "Rotate",
      group: "Transform"
    },
    "transform.size": {
      label: "Resize",
      group: "Transform"
    },
    "transform.pivot": {
      label: "Move the pivot",
      group: "Transform"
    },
    "transform.scale": {
      label: "Scale",
      group: "Transform"
    },
    "transform.snap": {
      label: "Toggle snapping",
      group: "Transform"
    },
    "view.frame": {
      label: "Frame the selection",
      group: "View"
    },
    "view.front": {
      label: "View from the front",
      group: "View"
    },
    "view.back": {
      label: "View from the back",
      group: "View"
    },
    "view.right": {
      label: "View from the right",
      group: "View"
    },
    "view.left": {
      label: "View from the left",
      group: "View"
    },
    "view.top": {
      label: "View from the top",
      group: "View"
    },
    "view.bottom": {
      label: "View from the bottom",
      group: "View"
    },
    "view.threeQuarter": {
      label: "3/4 view",
      group: "View"
    },
    "animation.key": {
      label: "Key the selected block",
      group: "Animation"
    }
  }
});

export const shared = [PIXEL_ART_PREFERENCES, PIXEL_ART_KEYBINDINGS];

export default [VOXEL_MODEL_PREFERENCES, VOXEL_MODEL_KEYBINDINGS];
