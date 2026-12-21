// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { ColorSequence } from "@jolly-pixel/color";

// Import Internal Dependencies
import {
  MeshHighlight,
  PeerHighlights,
  type MeshHighlightMode
} from "../../../src/index.ts";
import {
  PeerFrustumSync,
  PeerHighlightSync
} from "../../../src/network/index.ts";
import {
  createExample,
  orbitCamera
} from "../../shared/example.ts";
import { PEER_SELECTION_ROOM } from "../../shared/rooms.ts";
import {
  SESSION_STORAGE,
  Session
} from "../../shared/session.ts";
import { bindHighlightAndPeerPanel } from "../shared/highlight-panel.ts";
import { onCanvasPick } from "../shared/pointer-picking.ts";
import {
  Selectables,
  addSelectionLighting,
  toHex,
  type SelectableShape
} from "../shared/selectables.ts";

// CONSTANTS
const kModeStorageKey = "peer-selection-demo:mode";
const kModes: readonly MeshHighlightMode[] = [
  "outline",
  "highlight",
  "highlightJfa"
];
const kPeerColors = ColorSequence.default;
const kShapes: SelectableShape[] = [
  {
    id: "box",
    label: "Box",
    geometry: new THREE.BoxGeometry(1.4, 1.4, 1.4),
    position: [-6, 0.7, 0]
  },
  {
    id: "cone",
    label: "Cone",
    geometry: new THREE.ConeGeometry(1, 1.8, 8),
    position: [-3, 0.9, 0]
  },
  {
    id: "icosahedron",
    label: "Icosahedron",
    geometry: new THREE.IcosahedronGeometry(1, 0),
    position: [0, 1, 0]
  },
  {
    id: "sphere",
    label: "Sphere",
    geometry: new THREE.SphereGeometry(0.9, 24, 16),
    color: "#d94a90",
    position: [3, 1, 0]
  },
  {
    id: "torusKnot",
    label: "Torus Knot",
    geometry: new THREE.TorusKnotGeometry(0.8, 0.28, 200, 32),
    color: "#4ad991",
    position: [6, 1, 0]
  }
];

const {
  canvas,
  renderer,
  scene,
  camera,
  pane,
  start
} = await createExample({
  title: "Peer Selection (over network)",
  camera: orbitCamera(
    { x: 6, y: 5, z: 8 },
    { x: 0, y: 0.5, z: 0 }
  )
});

addSelectionLighting(scene);

const selectables = new Selectables();
for (const shape of kShapes) {
  scene.add(selectables.addShape(shape));
}

const session = await Session.join({
  roomName: PEER_SELECTION_ROOM,
  title: "Join peer selection session",
  storageKey: "peer-selection-demo:username"
});
const { room } = session;

const peerFrustumSync = new PeerFrustumSync({
  room,
  parent: scene,
  color: (clientId) => kPeerColors.pick(clientId)
});
peerFrustumSync.attach(camera);

const storedMode = SESSION_STORAGE.get(kModeStorageKey);
const highlight = new MeshHighlight({
  renderer,
  scene,
  camera,
  mode: kModes.find((mode) => mode === storedMode),
  peers: new PeerHighlights({
    colorAllocator: {
      peerColor: (peerId) => kPeerColors.pick(peerId),
      release: () => void 0
    }
  }),
  chips: true
});
for (const { id, object } of selectables.items) {
  highlight.register(id, object);
}

const peerHighlightSync = new PeerHighlightSync({
  room,
  highlight
});

onCanvasPick(canvas, {
  camera,
  pick: (raycaster) => selectables.pick(raycaster),
  onHover: (id) => highlight.hover(id),
  onClick: (id) => highlight.select(id)
});

const sessionFolder = pane.addFolder({ title: "Session" });
const presence = sessionFolder.addPresence();
const status = {
  hovered: "-",
  selected: "-",
  controls: "click to select/orbit, click a shape to select it"
};
sessionFolder.addMonitors(status, {
  controls: {},
  hovered: {},
  selected: {}
});
sessionFolder
  .addButton({ title: "Change name" })
  .on("click", () => session.rename());

function refreshPresence(): void {
  presence.update(session.presence(
    {
      color: toHex(highlight.appearance.selected.color),
      badge: selectables.displayLabel(highlight.selected)
    },
    (clientId) => {
      return {
        color: kPeerColors.pick(clientId),
        badge: selectables.displayLabel(highlight.peers.selectedObject(clientId))
      };
    }
  ));
}

function refreshStatus(): void {
  status.hovered = selectables.displayLabel(highlight.hovered);
  status.selected = selectables.displayLabel(highlight.selected);
  sessionFolder.refresh();
}

highlight.addEventListener("hoverChange", refreshStatus);
highlight.addEventListener("selectionChange", () => {
  refreshStatus();
  refreshPresence();
});
highlight.addEventListener("appearanceChange", refreshPresence);
highlight.addEventListener("techniqueChange", () => {
  SESSION_STORAGE.set(kModeStorageKey, highlight.mode);
});
highlight.peers.addEventListener("change", refreshPresence);
session.onPeersChange(refreshPresence);
refreshPresence();

bindHighlightAndPeerPanel({
  pane,
  highlight
});

start({
  update: () => {
    peerFrustumSync.update();
    highlight.update();
  },
  render: () => highlight.render()
});

window.addEventListener("beforeunload", () => {
  peerHighlightSync.destroy();
  peerFrustumSync.destroy();
  highlight.dispose();
});
