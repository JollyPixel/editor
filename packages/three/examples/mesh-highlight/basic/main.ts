// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type { TreeNode } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/tree";

// Import Internal Dependencies
import { MeshHighlight } from "../../../src/index.ts";
import {
  createExample,
  orbitCamera
} from "../../shared/example.ts";
import { bindHighlightAndPeerPanel } from "../shared/highlight-panel.ts";
import { onCanvasPick } from "../shared/pointer-picking.ts";
import {
  Selectables,
  addSelectionLighting,
  type SelectableShape
} from "../shared/selectables.ts";

// CONSTANTS
const kNoneOption = "";
const kPriorityOrbitRadius = 1.3;
const kPriorityOrbitCenter = new THREE.Vector3(-3.3, 0.9, 0);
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
    position: kPriorityOrbitCenter.toArray()
  },
  {
    id: "icosahedron",
    label: "Icosahedron",
    geometry: new THREE.IcosahedronGeometry(1, 0),
    position: [-0.7, 1, 0]
  },
  {
    id: "torusKnot",
    label: "Torus Knot",
    geometry: new THREE.TorusKnotGeometry(0.8, 0.28, 200, 32),
    color: "#4ad991",
    position: [1.8, 1, 0]
  }
];
const kClusterShapes: SelectableShape[] = [
  {
    id: "cluster-0",
    label: "Sphere",
    geometry: new THREE.SphereGeometry(0.6, 16, 12),
    position: [0, 1.2, 0]
  },
  {
    id: "cluster-1",
    label: "Torus",
    geometry: new THREE.TorusGeometry(0.6, 0.2, 8, 16),
    position: [-1, 0.5, 0.3]
  },
  {
    id: "cluster-2",
    label: "Cylinder",
    geometry: new THREE.CylinderGeometry(0.5, 0.5, 1.2, 12),
    position: [1, 0.6, -0.3]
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
  title: "Selection",
  stats: false,
  camera: orbitCamera(
    { x: 6, y: 5, z: 8 },
    { x: 0, y: 0.5, z: 0 }
  )
});

addSelectionLighting(scene);

const highlight = new MeshHighlight({
  renderer,
  scene,
  camera,
  appearance: { xray: true },
  chips: true
});
const { peers } = highlight;

const selectables = new Selectables();
const outlinerNodes: TreeNode[] = [];

function addStandalone(
  shape: SelectableShape
): THREE.Mesh {
  const mesh = selectables.addShape(shape);
  scene.add(mesh);
  outlinerNodes.push({ id: shape.id, label: shape.label });

  return mesh;
}

for (const shape of kShapes) {
  addStandalone(shape);
}

const cluster = new THREE.Group();
cluster.name = "Cluster";
cluster.position.set(4.5, 0, 0);
scene.add(cluster);
selectables.add(
  {
    id: "cluster",
    label: "Cluster (group)",
    object: cluster
  },
  false
);
for (const shape of kClusterShapes) {
  cluster.add(selectables.addShape({
    ...shape,
    label: `Cluster.${shape.label} (part of Cluster)`,
    color: "#d97a4a"
  }));
}
outlinerNodes.push({
  id: "cluster",
  label: "Cluster",
  children: kClusterShapes.map(({ id, label }) => {
    return { id, label };
  })
});

const priorityOrbiters = [
  {
    mesh: addStandalone({
      id: "orbiterBox",
      label: "Orbiter Box",
      geometry: new THREE.BoxGeometry(0.6, 0.6, 0.6),
      color: "#8c5a6b"
    }),
    angle: 0,
    speed: 0.6
  },
  {
    mesh: addStandalone({
      id: "orbiterTetra",
      label: "Orbiter Tetra",
      geometry: new THREE.TetrahedronGeometry(0.55),
      color: "#5a8c7a"
    }),
    angle: (Math.PI * 2) / 3,
    speed: -0.45
  },
  {
    mesh: addStandalone({
      id: "orbiterOcta",
      label: "Orbiter Octa",
      geometry: new THREE.OctahedronGeometry(0.55),
      color: "#8c7a5a"
    }),
    angle: (Math.PI * 4) / 3,
    speed: 0.8
  }
];

for (const { id, object } of selectables.items) {
  highlight.register(id, object);
}

function applyOrbiterPositions(): void {
  for (const { mesh, angle } of priorityOrbiters) {
    mesh.position.set(
      kPriorityOrbitCenter.x + (Math.cos(angle) * kPriorityOrbitRadius),
      kPriorityOrbitCenter.y,
      kPriorityOrbitCenter.z + (Math.sin(angle) * kPriorityOrbitRadius)
    );
  }
}
applyOrbiterPositions();

const wall = new THREE.Mesh(
  new THREE.BoxGeometry(1.4, 1.4, 1.4),
  new THREE.MeshStandardMaterial({ color: "#2a2a38" })
);
wall.name = "Occluder Wall";
wall.position.set(0.6, 1.8, 1.6);
scene.add(wall);

const outlinerPane = document.querySelector<HTMLElementTagNameMap["jolly-pane"]>(
  "#outliner jolly-pane"
);
if (outlinerPane === null) {
  throw new Error("mesh-highlight: no #outliner jolly-pane in this page's HTML");
}

const tree = document.createElement("jolly-tree");
tree.expanded = ["cluster"];
outlinerPane.append(tree);
refreshOutliner();

peers.addEventListener("change", refreshOutliner);

tree.addEventListener("jolly-select", (event) => {
  highlight.select(event.detail.selected[0] ?? null);
});

tree.addEventListener("jolly-toggle-expand", (event) => {
  const { id, expanded } = event.detail;
  tree.expanded = expanded ?
    [...tree.expanded, id] :
    tree.expanded.filter((expandedId) => expandedId !== id);
});

highlight.addEventListener("selectionChange", () => {
  const id = highlight.selected;
  tree.selected = id ? [id] : [];

  refreshStatus();
});
highlight.addEventListener("hoverChange", refreshStatus);

onCanvasPick(canvas, {
  camera,
  pick: (raycaster) => selectables.pick(raycaster),
  onHover: (id) => highlight.hover(id),
  onClick: (id) => highlight.select(id)
});

function withPeerBadges(
  node: TreeNode
): TreeNode {
  return {
    ...node,
    badges: peers.selectors(node.id).map((peerId) => {
      return {
        color: peers.peerColor(peerId),
        title: peerId
      };
    }),
    children: node.children?.map(withPeerBadges)
  };
}

function refreshOutliner(): void {
  tree.nodes = outlinerNodes.map(withPeerBadges);
}

const orbitTimer = new THREE.Timer();
const orbit = { spin: true };

function advanceOrbiters(): void {
  orbitTimer.update();
  const deltaSeconds = orbitTimer.getDelta();
  if (!orbit.spin) {
    return;
  }

  for (const orbiter of priorityOrbiters) {
    orbiter.angle += orbiter.speed * deltaSeconds;
  }
  applyOrbiterPositions();
}

function reshuffleOrbiters(): void {
  for (const orbiter of priorityOrbiters) {
    orbiter.angle = Math.random() * Math.PI * 2;
  }
  applyOrbiterPositions();
}

const statusFolder = pane.addFolder({ title: "Status" });
const status = {
  hovered: "-",
  selected: "-"
};

statusFolder.addMonitors(status, {
  hovered: {},
  selected: {}
});

function refreshStatus(): void {
  status.hovered = selectables.displayLabel(highlight.hovered);
  status.selected = selectables.displayLabel(highlight.selected);
  statusFolder.refresh();
}

const priorityStackFolder = pane.addFolder({ title: "Priority stack" });

priorityStackFolder.addNote({
  description: "Orbiters keep overlapping Cone - stays visible through them in " +
    "either highlight mode below, not in outline mode."
});

priorityStackFolder.addBinding(orbit, "spin");
priorityStackFolder.addBinding(wall, "visible", { label: "show occluder" });
priorityStackFolder
  .addButton({ title: "reshuffle now" })
  .on("click", reshuffleOrbiters);

bindHighlightAndPeerPanel({
  pane,
  highlight,
  boundingBox: true
});

const presenceOptions: Record<string, string> = { "(none)": kNoneOption };
for (const { id, label } of selectables.items) {
  presenceOptions[label] = id;
}

const presenceFolder = pane.addFolder({ title: "Presence" });
const fakePeers = {
  "Peer A": "torusKnot",
  "Peer B": "torusKnot",
  "Peer C": "orbiterBox",
  "Peer D": kNoneOption,
  "Peer E": kNoneOption
};

for (const peerId of Object.keys(fakePeers) as (keyof typeof fakePeers)[]) {
  presenceFolder
    .addBinding(fakePeers, peerId, { options: presenceOptions, label: peerId })
    .on("change", ({ value }) => {
      peers.select(peerId, value || null);
    });
  peers.select(peerId, fakePeers[peerId] || null);
}

highlight.select("cone");
refreshStatus();

start({
  update: () => {
    advanceOrbiters();
    highlight.update();
  },
  render: () => highlight.render()
});
