// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { CameraCompositor } from "../../../../../src/rendering/compositing/CameraCompositor.ts";
import { ThreeSceneEnvironment } from "../../../../../src/scene/ThreeSceneEnvironment.ts";
import { ThreeSceneGraph } from "../../../../../src/scene/ThreeSceneGraph.ts";
import {
  CANVAS_SIZE,
  createProbeRenderer,
  renderFrames
} from "./renderFrames.ts";

export interface EnvironmentProbeOptions {
  forceWebGL: boolean;
  environment: Partial<Systems.EnvironmentFile>;
  look?: [number, number, number];
  plane?: Pick<
    THREE.MeshStandardMaterialParameters,
    "color" | "emissive" | "metalness" | "roughness"
  >;
}

export interface EnvironmentProbeResult {
  center: number[];
  edge: number[];
}

export async function probeEnvironment(
  options: EnvironmentProbeOptions
): Promise<EnvironmentProbeResult> {
  const { environment: file, look = [0, 0, -1], plane } = options;
  const renderer = await createProbeRenderer(options.forceWebGL);
  const graph = new ThreeSceneGraph();
  const roomLoaded = Promise.withResolvers<void>();
  const environment = new ThreeSceneEnvironment(graph, {
    renderer: { source: renderer },
    logger: new Systems.Logger(),
    invalidate: () => roomLoaded.resolve()
  } as unknown as Systems.World<any, any>);
  environment.apply({
    ...Systems.ENVIRONMENT_PRESETS.default,
    sun: null,
    ambient: { skyColor: "#000000", groundColor: "#000000", intensity: 0 },
    sky: { kind: "color", color: "#000000" },
    fog: { kind: "none" },
    glow: null,
    toneMapping: { kind: "none", exposure: 1 },
    reflections: { kind: "none", intensity: 1 },
    ...file
  });
  if (file.reflections?.kind === "room") {
    await roomLoaded.promise;
  }

  const camera = new THREE.PerspectiveCamera(10, 1, 0.1, 100);
  camera.lookAt(...look);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.6),
    new THREE.MeshStandardNodeMaterial(plane)
  );
  mesh.position.z = -5;
  if (plane !== undefined) {
    graph.scene.add(mesh);
  }
  const compositor = new CameraCompositor(renderer);
  compositor.add({
    label: "main",
    threeCamera: camera,
    depth: 0,
    overlay: false,
    viewport: null,
    prepareRender: () => void 0
  });

  try {
    const pixelAt = await renderFrames(renderer, () => compositor.render(
      graph.scene,
      new Systems.CanvasDimensions(CANVAS_SIZE, CANVAS_SIZE),
      graph.postProcessing
    ));

    return {
      center: pixelAt(CANVAS_SIZE / 2, CANVAS_SIZE / 2),
      edge: pixelAt(2, CANVAS_SIZE / 2)
    };
  }
  finally {
    compositor.dispose();
    environment.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
    renderer.dispose();
  }
}
