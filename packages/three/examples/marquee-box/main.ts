// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  Grid,
  MarqueeBox,
  clientToNdc,
  intersectGround
} from "../../src/index.ts";
import {
  createExample,
  orbitCamera
} from "../shared/example.ts";
import { ORBIT_LEGEND } from "../shared/legend.ts";

// CONSTANTS
const kPresets = {
  "Classic ants": {
    width: 2,
    dashLength: 0.5,
    ratio: 0.5,
    speed: 1.5
  },
  "Slow and wide": {
    width: 4,
    dashLength: 1.5,
    ratio: 0.5,
    speed: 0.4
  },
  Frozen: {
    width: 2,
    dashLength: 0.5,
    ratio: 0.5,
    speed: 0
  }
};

type PresetName = keyof typeof kPresets;

const {
  canvas,
  scene,
  camera,
  controls: orbit,
  pane,
  start
} = await createExample({
  title: "Marquee Box",
  background: "#2b3440",
  camera: orbitCamera(
    { x: 10, y: 9, z: 12 },
    { x: 0, y: 1, z: 0 }
  ),
  legend: [
    {
      keys: ["Shift", "Drag"],
      description: "Select",
      details: "Hold Shift and drag over the ground to span the marquee across grid cells."
    },
    ...ORBIT_LEGEND
  ]
});

scene.add(new Grid({
  cell: {
    size: 1
  },
  section: {
    size: 8
  },
  fade: {
    distance: 60
  },
  axes: {
    show: false
  }
}));

const settings: {
  preset: PresetName;
  dashColor: string;
  gapColor: string;
} = {
  preset: "Classic ants",
  dashColor: "#ffffff",
  gapColor: "#000000"
};
const marquee = new MarqueeBox({
  position: { x: -2, y: 0, z: -2 },
  size: { x: 4, y: 3, z: 3 },
  ...kPresets[settings.preset]
});
scene.add(marquee);

pane.addFolder({ title: "Box" }).addBindings(marquee, {
  position: { label: "Min corner", min: -20, max: 20, step: 1 },
  size: { label: "Size", min: 1, max: 24, step: 1 }
});

const styleFolder = pane.addFolder({
  title: "Style"
});
styleFolder
  .addBinding(settings, "preset", {
    label: "Preset",
    options: {
      "Classic ants": "Classic ants",
      "Slow and wide": "Slow and wide",
      Frozen: "Frozen"
    }
  })
  .on("change", ({ value }) => {
    Object.assign(marquee.edges, kPresets[value]);
    pane.refresh();
  });
styleFolder.addBindings(marquee.edges, {
  width: { label: "Width", min: 1, max: 8, step: 0.5 },
  dashLength: { label: "Dash length", min: 0.1, max: 4, step: 0.05 },
  ratio: { label: "Ratio", min: 0, max: 1, step: 0.05 },
  speed: { label: "Speed", min: -6, max: 6, step: 0.1 }
});
styleFolder.addBindings(settings, {
  dashColor: { label: "Dash color" },
  gapColor: { label: "Gap color" }
}, () => {
  marquee.edges.colors = [settings.dashColor, settings.gapColor];
});

const raycaster = new THREE.Raycaster();
let dragOrigin: THREE.Vector3 | null = null;

function groundCell(
  event: PointerEvent
): THREE.Vector3 | null {
  const ndc = clientToNdc(canvas, event.clientX, event.clientY);
  if (ndc === null) {
    return null;
  }

  raycaster.setFromCamera(ndc, camera);
  const point = intersectGround(raycaster.ray)?.point;

  return point === undefined ?
    null :
    new THREE.Vector3(Math.floor(point.x), 0, Math.floor(point.z));
}

function spanCells(
  from: THREE.Vector3,
  to: THREE.Vector3
): void {
  const box = new THREE.Box3().setFromPoints([from, to]);
  box.max.add(new THREE.Vector3(1, marquee.size.y, 1));
  marquee.fromBox3(box);
  pane.refresh();
}

canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || !event.shiftKey) {
    return;
  }

  dragOrigin = groundCell(event);
  if (dragOrigin === null) {
    return;
  }

  orbit.enabled = false;
  canvas.setPointerCapture(event.pointerId);
  spanCells(dragOrigin, dragOrigin);
}, true);
canvas.addEventListener("pointermove", (event) => {
  const cell = dragOrigin === null ? null : groundCell(event);
  if (dragOrigin !== null && cell !== null) {
    spanCells(dragOrigin, cell);
  }
});
canvas.addEventListener("pointerup", (event) => {
  if (dragOrigin === null) {
    return;
  }

  dragOrigin = null;
  orbit.enabled = true;
  canvas.releasePointerCapture(event.pointerId);
});

start();
