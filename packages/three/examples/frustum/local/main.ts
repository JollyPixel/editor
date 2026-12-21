// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { PeerFrustum } from "../../../src/index.ts";
import {
  createExample,
  orbitCamera
} from "../../shared/example.ts";

// CONSTANTS
const kFovRange = { min: 20, max: 120, step: 1 };
const kAspectRange = { min: 0.5, max: 3, step: 0.05 };
const kNearRange = { min: 0.05, max: 5, step: 0.05 };
const kDepthRange = { min: 0.5, max: 6, step: 0.1 };
const kSpeedRange = { min: 0.1, max: 2, step: 0.1 };
const kWatcherColors = ["#f94144", "#f9c74f", "#577590", "#f3722c", "#90be6d"];
const kWatchersRange = { min: 0, max: kWatcherColors.length, step: 1 };
const kMaxNearRatio = 0.95;
const kLookAtTarget = new THREE.Vector3(0, 1, 0);
const kRestingPosition = new THREE.Vector3(-3, 2, 3);
const kOrbitRadius = 4;
const kOrbitHeight = 2;

const { scene, pane, start } = await createExample({
  title: "Peer Frustum",
  background: "#1e2a30",
  camera: orbitCamera(
    { x: 6, y: 5, z: 8 },
    { x: 0, y: 1, z: 0 }
  )
});

scene.add(new THREE.AxesHelper(1));
scene.add(new THREE.GridHelper(20, 20, "#3a4750", "#2a3439"));

const frustumFolder = pane.addFolder({
  title: "Frustum"
});
const labelFolder = pane.addFolder({
  title: "Label"
});
const poseFolder = pane.addFolder({
  title: "Pose"
});

const geometry = {
  fov: 50,
  aspect: 16 / 9,
  near: 0.3,
  depth: 1.5,
  showApex: false
};

const label = {
  watchers: 2
};

const pose = {
  animate: true,
  speed: 0.5
};
const poseTimer = new THREE.Timer();
const posePosition = kRestingPosition.clone();
let orbitElapsedSeconds = 0;

let frustum: PeerFrustum;

function applyPose(): void {
  frustum.position.copy(posePosition);
  frustum.lookAt(kLookAtTarget);
  frustum.rotateY(Math.PI);
}

function updatePose(): void {
  poseTimer.update();
  if (!pose.animate) {
    return;
  }

  orbitElapsedSeconds += poseTimer.getDelta() * pose.speed;
  posePosition.set(
    Math.cos(orbitElapsedSeconds) * kOrbitRadius,
    kOrbitHeight,
    Math.sin(orbitElapsedSeconds) * kOrbitRadius
  );
  applyPose();
}

function bindFrustumControls(
  target: PeerFrustum
): void {
  frustumFolder.disposeAll();

  frustumFolder.addBinding(target, "color");
  frustumFolder.addBinding(target, "visible");

  frustumFolder.addSeparator();
  frustumFolder
    .addBinding(geometry, "fov", kFovRange)
    .on("change", ({ value, last }) => last && rebuildFrustum({ fov: value }));
  frustumFolder
    .addBinding(geometry, "aspect", kAspectRange)
    .on("change", ({ value, last }) => last && rebuildFrustum({ aspect: value }));
  frustumFolder
    .addBinding(geometry, "near", kNearRange)
    .on("change", ({ value, last }) => last && rebuildFrustum({ near: value }));
  frustumFolder
    .addBinding(geometry, "depth", kDepthRange)
    .on("change", ({ value, last }) => last && rebuildFrustum({ depth: value }));
  frustumFolder
    .addBinding(geometry, "showApex")
    .on("change", ({ value }) => rebuildFrustum({ showApex: value }));

  labelFolder.disposeAll();
  labelFolder.addBinding(target, "displayName");
  labelFolder.addBinding(target, "showNameBox");
  labelFolder
    .addBinding(label, "watchers", kWatchersRange)
    .on("change", ({ value }) => {
      target.watcherColors = kWatcherColors.slice(0, value);
    });
}

type GeometryOverrides = Partial<typeof geometry>;

function rebuildFrustum(
  overrides: GeometryOverrides = {}
): void {
  queueMicrotask(() => {
    Object.assign(geometry, overrides);
    geometry.near = Math.min(
      geometry.near,
      geometry.depth * kMaxNearRatio
    );

    const { color, displayName, showNameBox, visible } = frustum;
    scene.remove(frustum);
    frustum.dispose();

    frustum = new PeerFrustum({
      ...geometry,
      color,
      displayName,
      showNameBox
    });
    frustum.visible = visible;
    frustum.watcherColors = kWatcherColors.slice(0, label.watchers);
    scene.add(frustum);
    applyPose();

    bindFrustumControls(frustum);
  });
}

frustum = new PeerFrustum({
  ...geometry,
  color: "#43aa8b",
  displayName: "Alice",
  showNameBox: true
});
frustum.watcherColors = kWatcherColors.slice(0, label.watchers);
scene.add(frustum);
applyPose();

bindFrustumControls(frustum);

poseFolder
  .addBinding(pose, "animate")
  .on("change", ({ value }) => {
    if (!value) {
      posePosition.copy(kRestingPosition);
      applyPose();
    }
  });
poseFolder.addBinding(pose, "speed", kSpeedRange);

start({ update: updatePose });
