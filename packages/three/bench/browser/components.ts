// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  AnchorGizmo,
  AreaBox,
  AudioGizmo,
  BoxControls,
  type BoxControlsOptions,
  CameraGizmo,
  COMPACT_GIZMO_APPEARANCE,
  Grid,
  type GridOptions,
  type HighlightTechnique,
  LightGizmo,
  MarqueeBox,
  MeshHighlight,
  type MeshHighlightMode,
  PeerFrustum,
  StrokedLines,
  StudioSky,
  TransformControls,
  type TransformControlsOptions,
  type TransformGizmoAppearanceOptions
} from "../../src/index.ts";
import type { Stage } from "./Stage.ts";

// CONSTANTS
const kModelAppearance: TransformGizmoAppearanceOptions = {
  ...COMPACT_GIZMO_APPEARANCE,
  rings: { frontOnly: false },
  viewRing: false
};
const kSceneAppearance: TransformGizmoAppearanceOptions = {
  ...COMPACT_GIZMO_APPEARANCE,
  planes: false,
  viewRing: false
};
const kSpacing = 1.5;
const kLens = {
  projection: "perspective",
  fov: 50,
  near: 0.1,
  far: 100,
  orthographicScale: 10
} as const;

export interface MountedComponent {
  objects: THREE.Object3D[];
  update?: () => void;
  render?: () => void;
  show?: (shown: boolean) => void;
}

export type ComponentFactory = (stage: Stage) => MountedComponent;

export const COMPONENTS: Record<string, ComponentFactory> = {
  "Control / empty group": repeated(1, () => new THREE.Group()),
  "TransformControls / defaults, translate": transform({ mode: "translate" }),
  "TransformControls / defaults, rotate": transform({ mode: "rotate" }),
  "TransformControls / voxel-model, translate": transform({
    mode: "translate",
    appearance: kModelAppearance
  }),
  "TransformControls / voxel-model, rotate": transform({
    mode: "rotate",
    appearance: kModelAppearance
  }),
  "TransformControls / voxel-model, scale": transform({
    mode: "scale",
    appearance: kModelAppearance
  }),
  "TransformControls / voxel-model, size": transform({
    mode: "scale",
    appearance: {
      ...kModelAppearance,
      directions: "both",
      scaleHandle: { kind: "slab" }
    }
  }),
  "TransformControls / scene, translate": transform({
    mode: "translate",
    appearance: kSceneAppearance
  }),
  "TransformControls / scene, rotate": transform({
    mode: "rotate",
    appearance: kSceneAppearance
  }),
  "BoxControls / resize xz": boxControls({}),
  "BoxControls / rotate y, flip xz": boxControls({
    resizeAxes: "none",
    rotateAxes: "y",
    flipAxes: "xz"
  }),
  "AreaBox / x1": repeated(1, areaBox),
  "AreaBox / x50": repeated(50, areaBox),
  "MarqueeBox / x1": repeated(1, () => new MarqueeBox()),
  "Grid / finite": grid({}),
  "Grid / infinite": grid({ infiniteGrid: true }),
  StudioSky: (stage) => {
    const sky = new StudioSky("dark");

    return {
      objects: [],
      show(shown) {
        stage.scene.backgroundNode = shown ? sky.node : null;
      }
    };
  },
  "CameraGizmo / x1": repeated(1, cameraGizmo),
  "CameraGizmo / x10": repeated(10, cameraGizmo),
  "LightGizmo / point x1 selected": repeated(1, () => lightGizmo(true)),
  "LightGizmo / point x50": repeated(50, () => lightGizmo(false)),
  "AudioGizmo / x50": repeated(50, () => new AudioGizmo()),
  "AnchorGizmo / x20": repeated(20, () => new AnchorGizmo()),
  "PeerFrustum / x1": repeated(1, peerFrustum),
  "PeerFrustum / x8": repeated(8, peerFrustum),
  "StrokedLines / 2 strokes": strokedLines,
  "MeshHighlight / outline": highlight({ technique: "outline" }),
  "MeshHighlight / bounding box": highlight({ technique: "boundingBox" }),
  "MeshHighlight / silhouette, box": highlight({ technique: "silhouette" }),
  "MeshHighlight / silhouette, torus knot": highlight({
    technique: "silhouette",
    geometry: () => new THREE.TorusKnotGeometry(1, 0.35, 96, 12)
  }),
  "MeshHighlight / silhouette, 8 peers": highlight({
    technique: "silhouette",
    peers: 8
  }),
  "MeshHighlight / highlight pass": highlight({ mode: "highlight" }),
  "MeshHighlight / highlight JFA pass": highlight({ mode: "highlightJfa" })
};

function transform(
  options: TransformControlsOptions
): ComponentFactory {
  return ({ camera, canvas, target }) => {
    const controls = new TransformControls(camera, canvas, options);
    controls.attach(target);

    return { objects: [controls.helper] };
  };
}

function boxControls(
  options: BoxControlsOptions
): ComponentFactory {
  return ({ camera, canvas, scene }) => {
    const box = new MarqueeBox({ size: { x: 3, y: 2, z: 3 } });
    scene.add(box);
    const before = new Set(box.children);
    new BoxControls(camera, canvas, options).attach(box);

    return {
      objects: box.children.filter((child) => !before.has(child))
    };
  };
}

function repeated(
  count: number,
  create: () => THREE.Object3D
): ComponentFactory {
  return () => {
    const columns = Math.ceil(Math.sqrt(count));
    const offset = (columns - 1) / 2;
    const group = new THREE.Group();
    for (let index = 0; index < count; index++) {
      const slot = new THREE.Group();
      slot.position.set(
        ((index % columns) - offset) * kSpacing,
        1.2,
        (Math.floor(index / columns) - offset) * kSpacing
      );
      slot.add(create());
      group.add(slot);
    }

    return { objects: [group] };
  };
}

function areaBox(): AreaBox {
  return new AreaBox({ displayName: "Spawn area" });
}

function cameraGizmo(): CameraGizmo {
  const gizmo = new CameraGizmo();
  gizmo.update(kLens, new THREE.Matrix4());

  return gizmo;
}

function lightGizmo(
  selected: boolean
): LightGizmo {
  const gizmo = new LightGizmo();
  gizmo.update(new THREE.PointLight("#ffe0a0", 1, 3));
  gizmo.selected = selected;

  return gizmo;
}

function peerFrustum(): PeerFrustum {
  return new PeerFrustum({ displayName: "Guest" });
}

function grid(
  options: GridOptions
): ComponentFactory {
  return () => {
    return { objects: [new Grid(options)] };
  };
}

function strokedLines(): MountedComponent {
  const lines = new StrokedLines({
    strokes: [
      { color: "#0b0d10", width: 5 },
      { color: "#ffffff", width: 2 }
    ]
  });
  lines.drawSegments(
    Array.from({ length: 64 * 6 }, (_, index) => Math.sin(index) * 3)
  );

  return { objects: [lines] };
}

interface HighlightScenario {
  mode?: MeshHighlightMode;
  technique?: HighlightTechnique;
  peers?: number;
  geometry?: () => THREE.BufferGeometry;
}

function highlight(
  scenario: HighlightScenario
): ComponentFactory {
  const {
    mode = "outline",
    technique,
    peers = 0,
    geometry = () => new THREE.BoxGeometry(1, 1, 1)
  } = scenario;

  return (stage) => {
    const { renderer, scene, camera } = stage;
    const targets = Array.from({ length: peers + 1 }, (_, index) => {
      const mesh = stage.addMesh(geometry());
      mesh.position.set((index % 3) * 2, 2, Math.floor(index / 3) * 2);

      return mesh;
    });
    const meshHighlight = new MeshHighlight({
      renderer,
      scene,
      camera,
      mode,
      renderScene: false,
      visibility: false,
      appearance: {
        xray: true,
        xrayDepthWrite: true,
        occludedOpacityScale: 0.35
      }
    });
    targets.forEach((mesh, index) => {
      meshHighlight.register(String(index), mesh, { technique });
      if (index === 0) {
        meshHighlight.select("0");
      }
      else {
        meshHighlight.peers.select(`peer-${index}`, String(index));
      }
    });
    if (mode !== "outline") {
      return {
        objects: [],
        render: () => meshHighlight.render()
      };
    }

    return {
      objects: targets.flatMap((mesh) => [...mesh.children]),
      update: () => meshHighlight.render()
    };
  };
}
