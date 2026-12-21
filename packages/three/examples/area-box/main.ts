// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  Color,
  ColorSequence
} from "@jolly-pixel/color";
import { formatVector } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/dialog";
import { Pane } from "@jolly-pixel/ui/facade";

// Import Internal Dependencies
import {
  AreaBox,
  BoxControls,
  Grid,
  clientToNdc,
  snapValue,
  type AreaBoxOptions,
  type BoxAxisPolicy,
  type BoxFlipPolicy,
  type SnapStep
} from "../../src/index.ts";
import {
  createExample,
  orbitCamera
} from "../shared/example.ts";

// CONSTANTS
const kSnapOptions: Record<string, SnapStep> = {
  "1 unit": 1,
  "half unit": 0.5,
  "4 units": 4,
  Free: 0
};
const kAxisOptions: Record<string, BoxAxisPolicy> = {
  "Ground (XZ)": "xz",
  "Volume (XYZ)": "xyz"
};
const kFlipOptions: Record<string, BoxFlipPolicy> = {
  None: "none",
  ...kAxisOptions
};
const kPivotOptions: Record<string, PivotMode> = {
  Center: "center",
  "Min corner": "corner"
};
const kUp = new THREE.Vector3(0, 1, 0);
const kBounds = new THREE.Box3(
  new THREE.Vector3(-16, 0, -16),
  new THREE.Vector3(16, 8, 16)
);
const kPalette = ColorSequence.default;

type PivotMode = "center" | "corner";

const {
  canvas,
  scene,
  camera,
  controls: orbit,
  pane,
  start
} = await createExample({
  title: "Area Box",
  background: "#12181d",
  camera: orbitCamera(
    { x: 14, y: 14, z: 18 },
    { x: 0, y: 0, z: 0 }
  ),
  legend: [
    {
      keys: ["Click"],
      description: "Select",
      details: "Click an area to select it, click the ground to deselect."
    },
    {
      keys: ["Drag"],
      description: "Move",
      details: "Drag the selected volume to move it on the ground plane."
    },
    {
      keys: ["Drag arrow"],
      description: "Resize",
      details: "Drag a face arrow to move that face alone."
    },
    {
      keys: ["Drag arc"],
      description: "Rotate",
      details: "Click one half of the corner arc to turn a quarter that way, or drag it around the pivot."
    },
    {
      keys: ["Click chip"],
      description: "Mirror",
      details: "Click a chip beside a face to request a mirror through the box center. " +
        "A plain box is symmetric, so only the Mirrored readout changes."
    },
    {
      keys: ["Ctrl", "Drag"],
      description: "Move vertically",
      details: "Hold Ctrl (Cmd on macOS) while dragging the volume, with move axes set to XYZ."
    },
    {
      keys: ["Alt"],
      description: "Ignore the grid",
      details: "Hold Alt during a gesture to suspend snapping."
    }
  ]
});

scene.add(new Grid({
  cell: {
    style: "cross",
    size: 1
  },
  section: {
    size: 12,
    color: "#393939"
  },
  fade: {
    distance: 50
  },
  axes: {
    show: false
  },
  hideCellOnSection: true
}));

const controls = new BoxControls<AreaBox>(camera, canvas, {
  snap: 1,
  moveAxes: "xyz",
  resizeAxes: "xz",
  rotateAxes: "y",
  flipAxes: "xz"
});

const areas: AreaBox[] = [];
let createdCount = 0;

function addArea(
  options: AreaBoxOptions
): AreaBox {
  const area = new AreaBox(options);
  scene.add(area);
  areas.push(area);
  createdCount++;

  return area;
}

function removeArea(
  area: AreaBox
): void {
  if (controls.box === area) {
    controls.detach();
  }

  areas.splice(areas.indexOf(area), 1);
  scene.remove(area);
  area.dispose();
}

const settings = {
  rotate: true,
  pivot: "center" as PivotMode,
  bounded: false
};
const readout = {
  selection: "none",
  min: "-",
  size: "-",
  mirrored: "-"
};

const selectionFolder = pane.addFolder({
  title: "Selection"
});
selectionFolder.addMonitors(readout, {
  selection: { label: "Area" },
  min: { label: "Min corner" },
  size: { label: "Size" },
  mirrored: { label: "Mirrored" }
});

const areasFolder = pane.addFolder({
  title: "Areas"
});
areasFolder
  .addButton({ title: "Add area…" })
  .on("click", () => areaDialog.open());
const removeButton = areasFolder.addButton({ title: "Remove selected" });
removeButton.on("click", () => {
  const { box: area } = controls;
  if (area !== null) {
    removeArea(area);
    select(null);
  }
});

const interactionFolder = pane.addFolder({
  title: "Interaction"
});
interactionFolder.addBindings(controls, {
  snap: { options: kSnapOptions },
  moveAxes: { label: "Move axes", options: kAxisOptions },
  resizeAxes: { label: "Resize axes", options: kAxisOptions },
  flipAxes: { label: "Flip axes", options: kFlipOptions }
});
interactionFolder
  .addBinding(settings, "rotate", { label: "Rotate" })
  .on("change", ({ value }) => {
    controls.rotateAxes = value ? "y" : "none";
  });
interactionFolder
  .addBinding(settings, "pivot", { label: "Pivot", options: kPivotOptions })
  .on("change", syncPivot);
interactionFolder
  .addBinding(settings, "bounded", { label: "Clamp to bounds" })
  .on("change", ({ value }) => {
    controls.bounds = value ? kBounds : null;
  });

function nextAreaDraft() {
  const color = Color.parse(kPalette.at(createdCount));

  return {
    displayName: `Area ${createdCount + 1}`,
    color: color?.withAlpha(AreaBox.Defaults.opacity).hex(true) ?? "#ffffffff",
    position: {
      x: (createdCount % 3) * 6,
      y: 0,
      z: Math.floor(createdCount / 3) * 6
    },
    size: { x: 4, y: 1, z: 4 }
  };
}

function createAreaDialog() {
  const draft = {
    ...nextAreaDraft(),
    shadeFaces: AreaBox.Defaults.shadeFaces
  };
  const edges = { ...AreaBox.Defaults.edges };

  const dialog = document.createElement("jolly-dialog");
  dialog.heading = "New area";
  document.body.append(dialog);

  const form = new Pane({
    container: dialog,
    grow: false,
    labelWidth: "13ch"
  });
  form.addBindings(draft, {
    displayName: { label: "Name" },
    color: { label: "Color" }
  });
  form.addSeparator();
  form.addBindings(draft, {
    position: { label: "Min corner", min: -20, max: 20, step: 1 },
    size: { label: "Size", min: 1, max: 24, step: 1 }
  });
  form.addSeparator();
  form.addBindings(edges, {
    opacity: { label: "Edge opacity", min: 0, max: 1, step: 0.05 },
    width: { label: "Edge width", min: 1, max: 6, step: 1 },
    show: { label: "Show edges" }
  });
  form.addBinding(draft, "shadeFaces", { label: "Shade faces" });

  const cancel = document.createElement("jolly-button");
  cancel.slot = "actions";
  cancel.textContent = "Cancel";
  cancel.addEventListener("click", () => dialog.close());

  const confirm = document.createElement("jolly-button");
  confirm.slot = "actions";
  confirm.variant = "accent";
  confirm.textContent = "Create";
  confirm.addEventListener("click", () => {
    const fill = Color.parse(draft.color);
    const area = addArea({
      ...draft,
      color: fill?.hex(),
      opacity: fill?.a,
      edges
    });
    dialog.close();
    select(area);
  });

  dialog.append(cancel, confirm);

  return {
    open(): void {
      Object.assign(draft, nextAreaDraft());
      form.refresh();
      dialog.showModal();
    }
  };
}

const areaDialog = createAreaDialog();

function refreshReadout(): void {
  const { box: area } = controls;
  if (area === null) {
    readout.selection = "none";
    readout.min = "-";
    readout.size = "-";
  }
  else {
    readout.selection = area.label?.displayName ?? "area";
    readout.min = formatVector(area.position);
    readout.size = formatVector(area.size);
  }

  removeButton.disabled = area === null;
  pane.refresh();
}

function select(
  area: AreaBox | null,
  from?: PointerEvent
): void {
  if (area === null) {
    controls.detach();
  }
  else {
    controls.attach(area, { from });
  }

  readout.mirrored = "-";
  syncPivot();
  refreshReadout();
}

function syncPivot(): void {
  const { box: area } = controls;
  controls.pivot = settings.pivot === "corner" && area !== null
    ? area.position.clone()
    : null;
}

function turnArea(
  area: AreaBox,
  turns: number
): void {
  const { min, max } = area.toBox3();
  const pivot = controls.pivot ?? min.clone().add(max).divideScalar(2);
  const step = typeof controls.snap === "number" ? controls.snap : 0;
  const corners = [min.clone(), max.clone()].map((corner) => {
    corner
      .sub(pivot)
      .applyAxisAngle(kUp, turns * Math.PI / 2)
      .add(pivot);

    return corner.set(
      snapValue(corner.x, step),
      snapValue(corner.y, step),
      snapValue(corner.z, step)
    );
  });

  area.fromBox3(new THREE.Box3().setFromPoints(corners));
}

const raycaster = new THREE.Raycaster();

canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || controls.isOverHandle(event)) {
    return;
  }

  const ndc = clientToNdc(canvas, event.clientX, event.clientY);
  if (ndc === null) {
    return;
  }

  raycaster.setFromCamera(ndc, camera);
  const [hit] = raycaster.intersectObjects(
    areas.map((area) => area.fill),
    false
  );
  select(
    areas.find((area) => area.fill === hit?.object) ?? null,
    event
  );
}, true);

controls.addEventListener("start", () => {
  orbit.enabled = false;
});
controls.addEventListener("end", () => {
  orbit.enabled = true;
  syncPivot();
  refreshReadout();
});
controls.addEventListener("rotate", ({ turns }) => {
  if (controls.box !== null) {
    turnArea(controls.box, turns);
    refreshReadout();
  }
});
controls.addEventListener("flip", ({ axis }) => {
  readout.mirrored = axis.toUpperCase();
  refreshReadout();
});
controls.addEventListener("change", refreshReadout);

select(addArea({
  displayName: "Spawn",
  color: kPalette.at(0),
  position: { x: -2, y: 0, z: -2 },
  size: { x: 6, y: 1, z: 4 }
}));

start();
