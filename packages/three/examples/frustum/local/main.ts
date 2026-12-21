// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { PeerFrustum } from "../../../src/index.ts";
import {
  createExample,
  orbitCamera
} from "../../shared/example.ts";

// CONSTANTS
const kWatcherColors = ["#f94144", "#f9c74f", "#577590", "#f3722c", "#90be6d"];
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

const settings = {
  color: "#43aa8b",
  visible: true,
  fov: 50,
  aspect: 16 / 9,
  near: 0.3,
  depth: 1.5,
  showApex: false,
  displayName: "Alice",
  showNameBox: true,
  watchers: 2
};
const pose = {
  animate: true,
  speed: 0.5
};
const poseTimer = new THREE.Timer();
const posePosition = kRestingPosition.clone();
let orbitElapsedSeconds = 0;

let frustum = createFrustum();

function createFrustum(): PeerFrustum {
  const created = new PeerFrustum(settings);
  scene.add(created);

  return created;
}

function applyStyle(): void {
  frustum.color = settings.color;
  frustum.visible = settings.visible;
  frustum.displayName = settings.displayName;
  frustum.showNameBox = settings.showNameBox;
  frustum.watcherColors = kWatcherColors.slice(0, settings.watchers);
}

function applyPose(): void {
  frustum.position.copy(posePosition);
  frustum.lookAt(kLookAtTarget);
  frustum.rotateY(Math.PI);
}

function rebuildFrustum(): void {
  settings.near = Math.min(
    settings.near,
    settings.depth * kMaxNearRatio
  );

  scene.remove(frustum);
  frustum.dispose();
  frustum = createFrustum();
  applyStyle();
  applyPose();
  pane.refresh();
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

const frustumFolder = pane.addFolder({
  title: "Frustum"
});
frustumFolder.addBindings(settings, {
  color: {},
  visible: {}
}, applyStyle);
frustumFolder.addSeparator();
frustumFolder.addBindings(settings, {
  fov: { min: 20, max: 120, step: 1 },
  aspect: { min: 0.5, max: 3, step: 0.05 },
  near: { min: 0.05, max: 5, step: 0.05 },
  depth: { min: 0.5, max: 6, step: 0.1 },
  showApex: {}
}, ({ last }) => last && rebuildFrustum());

pane.addFolder({ title: "Label" }).addBindings(settings, {
  displayName: {},
  showNameBox: {},
  watchers: { min: 0, max: kWatcherColors.length, step: 1 }
}, applyStyle);

const poseFolder = pane.addFolder({
  title: "Pose"
});
poseFolder
  .addBinding(pose, "animate")
  .on("change", ({ value }) => {
    if (!value) {
      posePosition.copy(kRestingPosition);
      applyPose();
    }
  });
poseFolder.addBinding(pose, "speed", { min: 0.1, max: 2, step: 0.1 });

applyStyle();
applyPose();
start({ update: updatePose });
