// Import Third-party Dependencies
import {
  COLOR_PICKER_DEFAULTS,
  COLOR_PICKER_OPTIONS
} from "@jolly-pixel/ui/color-picker";
import { definePreferences } from "@jolly-pixel/preferences";

export const RUNTIME_PREFERENCES = definePreferences({
  name: "runtime",
  label: "Overlays",
  fields: {
    stats: {
      type: "boolean",
      label: "Performance HUD",
      group: "Overlays",
      description: "Frame rate and draw calls in a corner of 3D viewports",
      default: true
    },
    viewHelper: {
      type: "boolean",
      label: "Axis gizmo",
      group: "Overlays",
      default: true
    },
    profiler: {
      type: "boolean",
      label: "Profiler",
      group: "Overlays",
      description: "The bottom dock with metric graphs and render costs",
      default: false
    },
    energySaving: {
      type: "enum",
      label: "Energy saving",
      group: "Rendering",
      description: "Caps 3D viewports at 30 fps; On battery needs Chromium or the desktop app",
      options: [
        {
          value: "off",
          label: "Off"
        },
        {
          value: "battery",
          label: "On battery"
        },
        {
          value: "always",
          label: "Always"
        }
      ],
      default: "off"
    }
  }
});

export const PEOPLE_PREFERENCES = definePreferences({
  name: "people",
  label: "People",
  fields: {
    shown: {
      type: "enum",
      label: "Show people",
      group: "People",
      description: "Whose cursors, cameras and selections you see; locks and edits always show",
      options: [
        {
          value: "everyone",
          label: "Everyone"
        },
        {
          value: "members",
          label: "Members"
        },
        {
          value: "nobody",
          label: "Only me"
        }
      ],
      default: "everyone"
    }
  }
});

export const LANTERN_PREFERENCES = definePreferences({
  name: "lantern",
  label: "Tours",
  fields: {
    seen: {
      type: "entries",
      label: "Finished tours",
      group: "Tours",
      description: "Clearing it offers each tour again",
      default: {}
    }
  }
});

export const CAMERA_PREFERENCES = definePreferences({
  name: "camera",
  label: "Camera",
  fields: {
    lookSensitivity: {
      type: "range",
      label: "Look sensitivity",
      group: "Look",
      description: "How fast a drag or a touchpad swipe turns the camera",
      min: 0.25,
      max: 4,
      step: 0.25,
      default: 1
    },
    invertY: {
      type: "boolean",
      label: "Invert vertical look",
      group: "Look",
      default: false
    },
    touchpadSwipe: {
      type: "enum",
      label: "Two-finger swipe",
      group: "Look",
      description: "While orbiting a pivot, a swipe always orbits",
      options: [
        {
          value: "look",
          label: "Looks around"
        },
        {
          value: "pan",
          label: "Pans"
        }
      ],
      default: "look"
    },
    flySpeed: {
      type: "range",
      label: "Fly speed",
      group: "Fly",
      description: "Scales each editor's starting speed; the wheel still changes it",
      min: 0.25,
      max: 4,
      step: 0.25,
      default: 1
    },
    forward: {
      type: "key",
      label: "Forward",
      group: "Fly",
      default: ["KeyW", "ArrowUp"]
    },
    back: {
      type: "key",
      label: "Back",
      group: "Fly",
      default: ["KeyS", "ArrowDown"]
    },
    left: {
      type: "key",
      label: "Left",
      group: "Fly",
      default: ["KeyA", "ArrowLeft"]
    },
    right: {
      type: "key",
      label: "Right",
      group: "Fly",
      default: ["KeyD", "ArrowRight"]
    },
    up: {
      type: "key",
      label: "Up",
      group: "Fly",
      default: ["Space"]
    },
    down: {
      type: "key",
      label: "Down",
      group: "Fly",
      default: ["ShiftLeft", "ShiftRight"]
    },
    lookUp: {
      type: "key",
      label: "Look up",
      group: "Look",
      default: ["KeyI"]
    },
    lookDown: {
      type: "key",
      label: "Look down",
      group: "Look",
      default: ["KeyK"]
    },
    lookLeft: {
      type: "key",
      label: "Look left",
      group: "Look",
      default: ["KeyJ"]
    },
    lookRight: {
      type: "key",
      label: "Look right",
      group: "Look",
      default: ["KeyL"]
    }
  }
});

export const COLOR_PICKER_PREFERENCES = definePreferences({
  name: "color-picker",
  label: "Color picker",
  fields: {
    space: {
      type: "enum",
      label: "Color space",
      group: "Color picker",
      description: "OKHSV keeps hue and lightness steps perceptually even",
      options: COLOR_PICKER_OPTIONS.space,
      default: COLOR_PICKER_DEFAULTS.space
    },
    selector: {
      type: "enum",
      label: "Selector",
      group: "Color picker",
      options: COLOR_PICKER_OPTIONS.selector,
      default: COLOR_PICKER_DEFAULTS.selector
    },
    channels: {
      type: "enum",
      label: "Channel fields",
      group: "Color picker",
      description: "The fields next to RGB in docked pickers",
      options: COLOR_PICKER_OPTIONS.channels,
      default: COLOR_PICKER_DEFAULTS.channels
    },
    harmony: {
      type: "enum",
      label: "Harmony",
      group: "Color picker",
      description: "Swatches for a color scheme built from the current color",
      options: COLOR_PICKER_OPTIONS.harmony,
      default: COLOR_PICKER_DEFAULTS.harmony
    },
    discrete: {
      type: "boolean",
      label: "Discrete wheel",
      group: "Color picker",
      description: "Snaps the wheel to hue sectors and saturation rings",
      default: COLOR_PICKER_DEFAULTS.discrete
    }
  }
});

export const HOST_PREFERENCES = [
  RUNTIME_PREFERENCES,
  PEOPLE_PREFERENCES,
  LANTERN_PREFERENCES,
  CAMERA_PREFERENCES,
  COLOR_PICKER_PREFERENCES
] as const;
