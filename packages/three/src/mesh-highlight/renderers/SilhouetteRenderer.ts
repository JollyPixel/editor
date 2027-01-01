// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  select,
  texture,
  uniform,
  uv,
  vec2,
  vec4
} from "three/tsl";

// Import Internal Dependencies
import type { ResolvedHighlightIndicator } from "../HighlightResolver.ts";
import type { MeshHighlightRendererContext } from "../MeshHighlight.ts";
import type { MeshHighlightAppearance } from "../MeshHighlightAppearance.ts";
import type { TslNode } from "../postprocess/tsl/tslNode.ts";
import { HighlightMask } from "../postprocess/HighlightMask.ts";
import type { MeshHighlightRenderer } from "./MeshHighlightRenderer.ts";
import { ObjectOverlayRenderer } from "./ObjectOverlayRenderer.ts";

// CONSTANTS
const kOffsets = [
  [-2, 0], [2, 0], [0, -2], [0, 2],
  [-1, -1], [1, -1], [-1, 1], [1, 1],
  [-1, 0], [1, 0], [0, -1], [0, 1]
];

export class SilhouetteRenderer implements MeshHighlightRenderer {
  #renderer: THREE.WebGPURenderer;
  #overlays: ObjectOverlayRenderer;
  #mask: HighlightMask;
  #material = new THREE.NodeMaterial();
  #quad = new THREE.QuadMesh(this.#material);
  #size = new THREE.Vector2();
  #pixel = new THREE.Vector2();
  #selection: readonly ResolvedHighlightIndicator[] = [];

  constructor(
    context: MeshHighlightRendererContext
  ) {
    const { renderer, scene, camera, overlayRegistry } = context;
    this.#renderer = renderer;
    this.#overlays = new ObjectOverlayRenderer({
      registry: overlayRegistry,
      camera
    });
    this.#mask = new HighlightMask(renderer, scene, camera, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter
    });
    const target = this.#mask.shared;
    target.depthTexture = new THREE.DepthTexture(1, 1);
    const depth = texture(target.depthTexture);
    const mask = texture(target.texture);
    const pixel = uniform(this.#pixel);
    const center = uv();
    let nearest = depth.sample(center).r;
    let source: TslNode<"vec2"> = center;
    for (const [x, y] of kOffsets) {
      const sample = center.add(pixel.mul(vec2(x, y)));
      const distance = depth.sample(sample).r;
      source = select(distance.lessThan(nearest), sample, source);
      nearest = nearest.min(distance);
    }

    const color = mask.sample(source);
    this.#material.name = "Selection silhouette";
    this.#material.depthWrite = false;
    this.#material.transparent = true;
    this.#material.depthNode = nearest;
    this.#material.fragmentNode = vec4(
      color.rgb,
      select(mask.sample(center).a.greaterThan(0), 0, color.a)
    );
  }

  sync(
    indicators: readonly ResolvedHighlightIndicator[],
    appearance: MeshHighlightAppearance
  ): void {
    this.#selection = indicators.filter(({ technique }) => technique === "silhouette");
    if (this.#selection.length === 0) {
      this.#mask.entries = [];
    }
    this.#material.depthTest = !appearance.xray;
    this.#overlays.sync(
      indicators.filter(({ technique }) => technique !== "silhouette"),
      appearance
    );
  }

  render(): void {
    this.#overlays.render();
    if (this.#selection.length === 0) {
      return;
    }

    const renderer = this.#renderer;
    const { x, y } = renderer.getDrawingBufferSize(this.#size);
    this.#pixel.set(1 / x, 1 / y);
    this.#mask.resize(x, y);
    this.#mask.entries = this.#selection.map(({ target, color, opacity }) => {
      return {
        target,
        color,
        opacity
      };
    });
    if (!this.#mask.render()) {
      return;
    }

    const { autoClear } = renderer;
    renderer.autoClear = false;
    try {
      this.#quad.render(renderer);
    }
    finally {
      renderer.autoClear = autoClear;
    }
  }

  dispose(): void {
    this.#selection = [];
    this.#overlays.dispose();
    this.#mask.dispose();
    this.#material.dispose();
  }
}
