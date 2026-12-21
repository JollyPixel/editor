// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  Grid,
  type GridOptions
} from "../../src/index.ts";
import {
  createExample,
  orbitCamera
} from "../shared/example.ts";
import { ORBIT_LEGEND } from "../shared/legend.ts";

// CONSTANTS
const kStyleOptions = {
  lines: "lines",
  cross: "cross"
} as const;
const kOrbitRadius = 4;
const kOrbitSpeed = 0.6;

const { scene, pane, start } = await createExample({
  title: "Grid",
  camera: orbitCamera(
    { x: 8, y: 6, z: 8 },
    { x: 0, y: 0, z: 0 }
  ),
  legend: ORBIT_LEGEND
});

scene.add(
  new THREE.AmbientLight("#ffffff", 0.6)
);

const referenceCube = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshBasicMaterial({
    color: "#4a90d9"
  })
);
referenceCube.position.y = 0.5;
scene.add(referenceCube);

const orbitTimer = new THREE.Timer();
let orbitElapsedSeconds = 0;

function updateReferenceCube(): void {
  orbitTimer.update();
  const delta = orbitTimer.getDelta();
  if (grid.fade.from !== "target") {
    referenceCube.position.set(0, 0.5, 0);

    return;
  }

  orbitElapsedSeconds += delta * kOrbitSpeed;
  referenceCube.position.set(
    Math.cos(orbitElapsedSeconds) * kOrbitRadius,
    0.5,
    Math.sin(orbitElapsedSeconds) * kOrbitRadius
  );
}

const gridFolder = pane.addFolder({
  title: "Grid"
});
const axesFolder = pane.addFolder({
  title: "Axes"
});

let grid = new Grid({
  fade: { target: referenceCube }
});
scene.add(grid);
bindGridControls(grid);

function bindGridControls(
  target: Grid
): void {
  const draft = {
    plane: target.plane.value,
    infiniteGrid: target.infiniteGrid,
    extent: target.extent,
    fadeFrom: target.fade.from,
    cellStyle: target.cellStyle.value,
    sectionStyle: target.sectionStyle.value
  };

  function rebuild(
    { last }: { last: boolean; }
  ): void {
    if (last) {
      rebuildGrid({
        plane: draft.plane,
        infiniteGrid: draft.infiniteGrid,
        extent: draft.extent,
        fade: { from: draft.fadeFrom },
        cell: { style: draft.cellStyle },
        section: { style: draft.sectionStyle }
      });
    }
  }

  gridFolder.disposeAll();
  gridFolder
    .addBinding(target, "followCamera")
    .hidden = target.infiniteGrid;
  gridFolder.addBinding(target, "enabled");
  gridFolder.addBindings(draft, {
    plane: { options: { xz: "xz", xy: "xy", yz: "yz" } }
  }, rebuild);
  gridFolder.addBindings(target, {
    crossSize: { min: 0.05, max: 0.5, step: 0.01 },
    offset: { min: -5, max: 5, step: 0.1 }
  });
  gridFolder.addBindings(draft, {
    infiniteGrid: {},
    extent: { min: 5, max: 500, step: 5 }
  }, rebuild);

  gridFolder.addSeparator();
  gridFolder.addBindings(draft, {
    fadeFrom: { options: { camera: "camera", origin: "origin", target: "target" } }
  }, rebuild);
  gridFolder.addBindings(target, {
    fadeDistance: { min: 10, max: 500, step: 5 },
    fadeStrength: { min: 0.1, max: 5, step: 0.1 }
  });

  gridFolder.addSeparator();
  gridFolder.addBindings(draft, {
    cellStyle: { options: kStyleOptions }
  }, rebuild);
  gridFolder.addBinding(target, "cellSize", { min: 0.1, max: 10, step: 0.1 });
  gridFolder.addBinding(target.cellColor, "value", { label: "cellColor" });
  gridFolder.addBindings(target, {
    cellThickness: { min: 0.5, max: 5, step: 0.1 },
    hideCellOnSection: {},
    hideCellOnSectionFadeWidth: { min: 0.05, max: 3, step: 0.05 }
  });

  gridFolder.addSeparator();
  gridFolder.addBinding(target, "showSection");
  gridFolder.addBindings(draft, {
    sectionStyle: { options: kStyleOptions }
  }, rebuild);
  gridFolder.addBinding(target, "sectionSize", { min: 2, max: 50, step: 1 });
  gridFolder.addBinding(target.sectionColor, "value", { label: "sectionColor" });
  gridFolder.addBinding(target, "sectionThickness", { min: 0.5, max: 8, step: 0.1 });

  axesFolder.disposeAll();
  axesFolder.addBindings(target, {
    showAxes: {},
    axisThickness: { min: 0.5, max: 6, step: 0.1 }
  });
  for (const label of ["xAxisColor", "yAxisColor", "zAxisColor"] as const) {
    axesFolder.addBinding(target[label], "value", { label });
  }
}

function rebuildGrid(
  overrides: GridOptions
): void {
  queueMicrotask(() => {
    const next = grid.cloneWith(overrides);
    scene.remove(grid);
    grid.dispose();

    grid = next;
    scene.add(grid);
    bindGridControls(grid);
  });
}

start({ update: updateReferenceCube });
