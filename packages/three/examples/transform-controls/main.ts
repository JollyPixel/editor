// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { formatVector } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  Grid,
  TransformControls,
  type TransformDirectionPolicy,
  type TransformGizmoAppearanceOptions,
  type TransformHandle,
  type TransformMode,
  type TransformPivot,
  type TransformPlaneColorPolicy
} from "../../src/index.ts";
import {
  createExample,
  orbitCamera
} from "../shared/example.ts";

// CONSTANTS
const kModeOptions: Record<string, TransformMode> = {
  Pos: "translate",
  Angle: "rotate",
  Scale: "scale"
};
const kOrientationOptions: Record<string, OrientationName> = {
  Global: "world",
  Local: "local",
  Parent: "parent",
  View: "view"
};
const kPivotOptions = {
  Origin: "origin",
  "Bottom corner": "corner",
  "Top face": "top",
  Custom: "custom"
} as const;
const kPivotPresets: Record<PivotPresetName, THREE.Vector3Like> = {
  origin: { x: 0, y: 0, z: 0 },
  corner: { x: -1, y: -1, z: -1 },
  top: { x: 0, y: 1, z: 0 }
};
const kTranslateSnapOptions: Record<string, number> = {
  "1 unit": 1,
  "half unit": 0.5,
  "4 units": 4,
  Free: 0
};
const kRotateSnapOptions: Record<string, number> = {
  "15 degrees": 15,
  "45 degrees": 45,
  "90 degrees": 90,
  Free: 0
};
const kScaleSnapOptions: Record<string, number> = {
  Quarter: 0.25,
  Half: 0.5,
  Free: 0
};
const kDirectionOptions: Record<string, TransformDirectionPolicy> = {
  Positive: "positive",
  Negative: "negative",
  Mirrored: "both"
};
const kShapeOptions = {
  Arrow: "arrow",
  Sphere: "sphere",
  Cube: "cube"
} as const;

type PivotName = typeof kPivotOptions[keyof typeof kPivotOptions];
type PivotPresetName = Exclude<PivotName, "custom">;
type OrientationName = "world" | "local" | "parent" | "view";
type ShapeName = typeof kShapeOptions[keyof typeof kShapeOptions];

const {
  canvas,
  scene,
  camera,
  controls: orbit,
  pane,
  start
} = await createExample({
  title: "Transform Controls",
  background: "#161a21",
  camera: orbitCamera(
    { x: 8, y: 7, z: 10 },
    { x: 0, y: 1, z: 0 }
  ),
  legend: [
    {
      keys: ["Drag handle"],
      description: "Transform",
      details: "Drag a handle to translate, rotate or scale the cube."
    },
    {
      keys: ["Alt", "Drag"],
      description: "Ignore the grid",
      details: "Hold Alt during a gesture to suspend snapping."
    },
    {
      keys: ["Esc"],
      description: "Cancel",
      details: "Press Escape during a gesture to restore the cube."
    },
    {
      keys: ["Drag"],
      description: "Orbit",
      details: "Drag outside the gizmo to orbit the camera."
    }
  ]
});

scene.add(new Grid({
  cell: {
    style: "cross",
    size: 1
  },
  section: {
    size: 8,
    color: "#3c424b"
  },
  fade: {
    distance: 50
  },
  axes: {
    show: false
  },
  hideCellOnSection: true
}));

scene.add(
  new THREE.HemisphereLight("#dceaff", "#151820", 2.5),
  new THREE.DirectionalLight("#ffffff", 3)
);

const parent = new THREE.Group();
parent.rotation.y = Math.PI / 6;
scene.add(parent);

const target = new THREE.Mesh(
  new THREE.BoxGeometry(2, 2, 2),
  new THREE.MeshStandardMaterial({
    color: "#a7b0bf",
    roughness: 0.65
  })
);
target.position.set(0, 1, 0);
parent.add(target);

const pivotAnchor = new THREE.Object3D();
target.add(pivotAnchor);

const settings = {
  mode: "translate" as TransformMode,
  orientation: "world" as OrientationName,
  pivot: "origin" as PivotName,
  editPivot: false,
  values: {
    x: target.position.x,
    y: target.position.y,
    z: target.position.z
  },
  translateSnap: 1,
  rotateSnap: 15,
  scaleSnap: 0.25,
  directions: "positive" as TransformDirectionPolicy,
  shape: "arrow" as ShapeName,
  scaleShape: "cube" as ShapeName,
  planes: true,
  planeSize: 0.3,
  planeInset: 0.125,
  planeOpacity: 0.3,
  planeBorder: 0.02,
  planeColor: "normal" as TransformPlaneColorPolicy,
  gap: 0,
  viewRing: true,
  frontOnly: true,
  center: true,
  centerColor: "#ffffff",
  pivotCenterColor: "#ffb020",
  hideAligned: false,
  flipTowardCamera: false,
  outline: true,
  outlineColor: "#080b11",
  outlineWidth: 2,
  size: 0.09
};
const axes = {
  x: true,
  y: true,
  z: true
};
const readout = {
  position: formatVector(target.position),
  rotation: formatVector(degrees(target.rotation)),
  scale: formatVector(target.scale),
  state: "idle"
};

const statusFolder = pane.addFolder({ title: "Target" });
statusFolder.addMonitors(readout, {
  position: { label: "Position" },
  rotation: { label: "Rotation" },
  scale: { label: "Scale" },
  state: { label: "Gesture" }
});

const transformFolder = pane.addFolder({ title: "Transform" });
const { mode: modeGroup, orientation: orientationGroup } = transformFolder.addBindings(settings, {
  mode: {
    label: "",
    view: "buttons",
    options: kModeOptions
  },
  orientation: {
    label: "",
    view: "buttons",
    options: kOrientationOptions
  }
}, changeSubject);
modeGroup.element.setAttribute("aria-label", "Transform mode");
orientationGroup.element.setAttribute("aria-label", "Transform orientation");
transformFolder
  .addBinding(settings, "values", { label: "Values", step: 0.01 })
  .on("change", applyValues);
transformFolder
  .addBinding(settings, "pivot", { label: "Pivot", options: kPivotOptions })
  .on("change", ({ value }) => {
    if (value !== "custom") {
      pivotAnchor.position.copy(kPivotPresets[value]);
    }
    changeSubject();
  });
transformFolder
  .addBinding(settings, "editPivot", { label: "Edit pivot" })
  .on("change", changeSubject);

const translateFolder = pane.addFolder({ title: "Pos mode" });
translateFolder.addBindings(settings, {
  translateSnap: { label: "Snap", options: kTranslateSnapOptions },
  shape: { label: "Handle", options: kShapeOptions }
}, rebuild);

const rotateFolder = pane.addFolder({ title: "Angle mode" });
rotateFolder.addBindings(settings, {
  rotateSnap: { label: "Snap", options: kRotateSnapOptions },
  viewRing: { label: "View ring" },
  frontOnly: { label: "Front only" }
}, rebuild);

const scaleFolder = pane.addFolder({ title: "Scale mode" });
scaleFolder.addBindings(settings, {
  scaleSnap: { label: "Snap", options: kScaleSnapOptions },
  scaleShape: { label: "Handle", options: kShapeOptions }
}, rebuild);

const axisHandlesFolder = pane.addFolder({ title: "Pos and Scale handles" });
axisHandlesFolder.addBindings(settings, {
  directions: { label: "Directions", options: kDirectionOptions },
  planes: { label: "Planes" },
  planeSize: { label: "Plane size", min: 0.1, max: 0.8, step: 0.01 },
  planeInset: { label: "Plane inset", min: 0, max: 1, step: 0.005 },
  planeOpacity: { label: "Plane opacity", min: 0.1, max: 1, step: 0.05 },
  planeBorder: { label: "Plane border", min: 0, max: 0.1, step: 0.005 },
  planeColor: { label: "Plane color", options: { Normal: "normal", Blend: "blend" } },
  gap: { label: "Gap", min: 0, max: 0.4, step: 0.01 },
  center: { label: "Center" },
  hideAligned: { label: "Hide aligned" },
  flipTowardCamera: { label: "Flip to camera" }
}, restyle);

const gizmoFolder = pane.addFolder({ title: "Every mode" });
gizmoFolder.addBindings(axes, {
  x: { label: "X axis" },
  y: { label: "Y axis" },
  z: { label: "Z axis" }
}, rebuild);
gizmoFolder.addBindings(settings, {
  centerColor: { label: "Center color" },
  pivotCenterColor: { label: "Pivot color" },
  size: { label: "Size", min: 0.04, max: 0.2, step: 0.005 },
  outline: { label: "Outline" },
  outlineColor: { label: "Outline color" },
  outlineWidth: { label: "Outline width", min: 0.5, max: 6, step: 0.5 }
}, restyle);

function changeSubject(): void {
  rebuild();
  showModeFolders();
  refreshReadout();
}

function showModeFolders(): void {
  const mode = activeMode();
  translateFolder.hidden = mode !== "translate";
  rotateFolder.hidden = mode !== "rotate";
  scaleFolder.hidden = mode !== "scale";
  axisHandlesFolder.hidden = mode === "rotate";
  modeGroup.disabled = settings.editPivot;
  orientationGroup.disabled = mode === "scale";
}

function activeMode(): TransformMode {
  return settings.editPivot ? "translate" : settings.mode;
}

function resolvePivot(): TransformPivot {
  if (settings.editPivot || settings.pivot === "origin") {
    return "origin";
  }

  return settings.pivot === "custom"
    ? pivotAnchor
    : kPivotPresets[settings.pivot];
}

let transform = createTransformControls();

function appearance(): TransformGizmoAppearanceOptions {
  return {
    size: settings.size,
    gap: settings.gap,
    directions: settings.directions,
    handle: {
      kind: settings.shape
    },
    scaleHandle: {
      kind: settings.scaleShape
    },
    planes: settings.planes
      ? {
        size: settings.planeSize,
        inset: settings.planeInset,
        opacity: settings.planeOpacity,
        border: settings.planeBorder > 0 ? settings.planeBorder : false,
        color: settings.planeColor
      }
      : false,
    center: settings.center
      ? {
        interactive: true,
        color: settings.editPivot
          ? settings.pivotCenterColor
          : settings.centerColor
      }
      : false,
    viewRing: settings.viewRing ? {} : false,
    rings: {
      frontOnly: settings.frontOnly
    },
    hideAligned: settings.hideAligned,
    flipTowardCamera: settings.flipTowardCamera,
    outline: settings.outline
      ? {
        color: settings.outlineColor,
        width: settings.outlineWidth
      }
      : false
  };
}

function createTransformControls(): TransformControls {
  const controls = new TransformControls(camera, canvas, {
    mode: activeMode(),
    orientation: settings.orientation,
    pivot: resolvePivot(),
    snap: {
      translate: settings.translateSnap || null,
      rotate: THREE.MathUtils.degToRad(settings.rotateSnap) || null,
      scale: settings.scaleSnap || null
    },
    axes,
    appearance: appearance()
  });
  controls.attach(settings.editPivot ? pivotAnchor : target);
  controls.addEventListener("start", ({ mode, handle }) => {
    orbit.enabled = false;
    readout.state = `${mode} ${describeHandle(handle)}`;
    pane.refresh();
  });
  controls.addEventListener("change", () => {
    if (settings.editPivot) {
      settings.pivot = "custom";
    }
    refreshReadout();
  });
  controls.addEventListener("end", ({ cancelled }) => {
    orbit.enabled = true;
    readout.state = cancelled ? "cancelled" : "idle";
    pane.refresh();
  });
  scene.add(controls.helper);

  return controls;
}

function restyle(): void {
  transform.appearance = appearance();
}

function rebuild(): void {
  scene.remove(transform.helper);
  transform.dispose();
  transform = createTransformControls();
}

function applyValues(): void {
  const { x, y, z } = settings.values;
  if (settings.editPivot) {
    pivotAnchor.position.set(x, y, z);
    settings.pivot = "custom";
  }
  else if (settings.mode === "translate") {
    target.position.set(x, y, z);
  }
  else if (settings.mode === "rotate") {
    target.rotation.set(
      THREE.MathUtils.degToRad(x),
      THREE.MathUtils.degToRad(y),
      THREE.MathUtils.degToRad(z)
    );
  }
  else {
    target.scale.set(x, y, z);
  }
  refreshReadout();
}

function modeValues(): THREE.Vector3Like {
  if (settings.editPivot) {
    return pivotAnchor.position;
  }
  if (settings.mode === "translate") {
    return target.position;
  }

  return settings.mode === "rotate"
    ? degrees(target.rotation)
    : target.scale;
}

function refreshReadout(): void {
  const { x, y, z } = modeValues();
  settings.values = {
    x: round(x),
    y: round(y),
    z: round(z)
  };
  readout.position = formatVector(target.position);
  readout.rotation = formatVector(degrees(target.rotation));
  readout.scale = formatVector(target.scale);
  pane.refresh();
}

function describeHandle(
  handle: TransformHandle
): string {
  switch (handle.kind) {
    case "axis":
      return handle.axis.toUpperCase();
    case "plane":
      return `plane ⟂ ${handle.normal.toUpperCase()}`;
    default:
      return handle.kind;
  }
}

function round(
  value: number
): number {
  return Math.round(value * 100) / 100;
}

function degrees(
  rotation: THREE.Euler
): THREE.Vector3Like {
  return {
    x: THREE.MathUtils.radToDeg(rotation.x),
    y: THREE.MathUtils.radToDeg(rotation.y),
    z: THREE.MathUtils.radToDeg(rotation.z)
  };
}

showModeFolders();
start();
