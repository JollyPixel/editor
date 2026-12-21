// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { markHighlightOverlay } from "./HighlightOverlay.ts";
import {
  writeOuterColor,
  type SilhouetteGeometry,
  type SilhouetteRings
} from "./silhouetteGeometry.ts";

// CONSTANTS
export const SILHOUETTE_LINEWIDTH = 0.05;
const kXrayRenderOrder = 999;
const kInitialCameraPosition = new THREE.Vector3(1e6, 1e6, 1e6);
const kWorldScale = new THREE.Vector3();
const kLocalCameraPosition = new THREE.Vector3();

export interface SilhouetteView {
  key: string;
  build(
    rings: SilhouetteRings,
    reusable?: THREE.BufferGeometry
  ): SilhouetteGeometry;
}

export interface SilhouetteShape {
  viewFrom(
    localCameraPosition: THREE.Vector3
  ): SilhouetteView;
}

export interface SilhouetteAnchorOptions {
  /**
   * Object the overlay is attached to.
   */
  target: THREE.Object3D;
  /**
   * @default "#ffffff"
   */
  color?: THREE.ColorRepresentation;
  /**
   * @default 1
   */
  opacity?: number;
  /**
   * Bar thickness in world units, not CSS pixels.
   * @default 0.05
   */
  linewidth?: number;
  /**
   * Draws the outline through other geometry.
   * @default false
   */
  xray?: boolean;
  /**
   * @default xray ? (peer ? kXrayRenderOrder - 1 : kXrayRenderOrder) : (peer ? 0 : 1)
   */
  renderOrder?: number;
  /**
   * Thin neutral bar between the surface and the colored outline. `0` disables it.
   * @default 0.02
   */
  innerThickness?: number;
  /**
   * @default "#000000"
   */
  innerColor?: THREE.ColorRepresentation;
  /**
   * Opacity of the portion hidden behind other geometry, when xray is
   * enabled. Drawn as a second depth-tested pass so the visible portion
   * stays at `opacity` and only the occluded one dims.
   * @default opacity (no dimming, matches the pre-existing xray behavior)
   */
  occludedOpacity?: number;
  /**
   * Renders above peer indicators when both land on adjoining geometry.
   * Only used to pick the default `renderOrder`; ignored when `renderOrder`
   * is given explicitly.
   * @default false
   */
  peer?: boolean;
  /**
   * Keeps the visible portion writing depth under xray, so transparent passes
   * drawn later (a grid, for instance) are hidden behind the outline.
   * @default false
   */
  xrayDepthWrite?: boolean;
}

export interface HighlightSilhouetteOptions extends SilhouetteAnchorOptions {
  /**
   * Mesh to outline. The overlay is attached to it.
   */
  target: THREE.Mesh;
}

type SilhouetteMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

function defaultRenderOrder(
  xray: boolean,
  peer: boolean
): number {
  if (xray) {
    return peer ? kXrayRenderOrder - 1 : kXrayRenderOrder;
  }

  return peer ? 0 : 1;
}

function createBackPass(
  front: SilhouetteMesh,
  occludedOpacity: number,
  renderOrder: number
): SilhouetteMesh {
  const material = front.material.clone();
  material.visible = true;
  material.opacity = occludedOpacity;
  material.depthFunc = THREE.GreaterDepth;
  material.depthWrite = false;

  const mesh = new THREE.Mesh(front.geometry, material);
  mesh.renderOrder = renderOrder;
  mesh.frustumCulled = false;

  return mesh;
}

function largestWorldScale(
  target: THREE.Object3D
): number {
  target.getWorldScale(kWorldScale);
  const scale = Math.max(
    Math.abs(kWorldScale.x),
    Math.abs(kWorldScale.y),
    Math.abs(kWorldScale.z)
  );

  return scale > 0 ? scale : 1;
}

function localRings(
  rings: SilhouetteRings,
  scale: number
): SilhouetteRings {
  return {
    ...rings,
    innerThickness: rings.innerThickness / scale,
    linewidth: rings.linewidth / scale
  };
}

export abstract class HighlightSilhouette extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  #target: THREE.Object3D;
  #shape: SilhouetteShape;
  #scale: number;
  #viewKey: string;
  #rings: SilhouetteRings;
  #renderOrder: number;
  #xray: boolean;
  #xrayDepthWrite: boolean;
  #occludedOpacity: number;
  #outerColorStart: number;
  #back: SilhouetteMesh | null = null;

  protected constructor(
    shape: SilhouetteShape,
    options: SilhouetteAnchorOptions
  ) {
    const {
      target,
      color = "#ffffff",
      opacity = 1,
      linewidth = SILHOUETTE_LINEWIDTH,
      xray = false,
      peer = false,
      renderOrder = defaultRenderOrder(xray, peer),
      innerThickness = 0.02,
      innerColor = "#000000",
      occludedOpacity = opacity,
      xrayDepthWrite = false
    } = options;

    const rings: SilhouetteRings = {
      innerThickness,
      linewidth,
      innerColor: new THREE.Color(innerColor),
      color: new THREE.Color(color)
    };
    const scale = largestWorldScale(target);
    const view = shape.viewFrom(kInitialCameraPosition);
    const built = view.build(localRings(rings, scale));

    super(
      built.geometry,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity,
        depthTest: true
      })
    );

    this.#target = target;
    this.#shape = shape;
    this.#scale = scale;
    this.#viewKey = view.key;
    this.#rings = rings;
    this.#renderOrder = renderOrder;
    this.#xray = xray;
    this.#xrayDepthWrite = xrayDepthWrite;
    this.#occludedOpacity = occludedOpacity;
    this.#outerColorStart = built.outerColorStart;
    this.renderOrder = renderOrder;
    this.frustumCulled = false;
    markHighlightOverlay(this);
    target.add(this);

    this.#applyXray();
  }

  get color(): THREE.Color {
    return this.#rings.color.clone();
  }

  set color(
    color: THREE.ColorRepresentation
  ) {
    this.#rings.color.set(color);
    writeOuterColor(this.geometry, this.#outerColorStart, this.#rings.color);
  }

  get opacity(): number {
    return this.material.opacity;
  }

  set opacity(
    opacity: number
  ) {
    this.material.opacity = opacity;
    this.material.visible = this.material.depthWrite || opacity !== 0;
  }

  get linewidth(): number {
    return this.#rings.linewidth;
  }

  set linewidth(
    linewidth: number
  ) {
    this.#rings.linewidth = linewidth;
  }

  get xray(): boolean {
    return this.#xray;
  }

  set xray(
    xray: boolean
  ) {
    this.#xray = xray;
    this.#applyXray();
  }

  get occludedOpacity(): number {
    return this.#occludedOpacity;
  }

  set occludedOpacity(
    occludedOpacity: number
  ) {
    this.#occludedOpacity = occludedOpacity;
    this.#applyXray();
  }

  update(
    cameraWorldPosition: THREE.Vector3
  ): void {
    const scale = largestWorldScale(this.#target);
    const localCameraPosition = this.#target.worldToLocal(
      kLocalCameraPosition.copy(cameraWorldPosition)
    );
    const view = this.#shape.viewFrom(localCameraPosition);
    if (scale === this.#scale && view.key === this.#viewKey) {
      return;
    }

    const built = view.build(localRings(this.#rings, scale), this.geometry);
    this.#scale = scale;
    this.#viewKey = view.key;
    this.#outerColorStart = built.outerColorStart;
    if (built.geometry === this.geometry) {
      return;
    }

    this.geometry.dispose();
    this.geometry = built.geometry;
    if (this.#back) {
      this.#back.geometry = built.geometry;
    }
  }

  override dispose(): void {
    this.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.#back?.material.dispose();
  }

  #applyXray(): void {
    this.material.depthWrite = !this.#xray || this.#xrayDepthWrite;

    this.material.visible = this.material.depthWrite || this.material.opacity !== 0;
    if (!this.#xray || this.#occludedOpacity === 0) {
      this.#back?.removeFromParent();
      this.#back?.material.dispose();
      this.#back = null;

      return;
    }

    if (this.#back) {
      this.#back.material.opacity = this.#occludedOpacity;
    }
    else {
      this.#back = createBackPass(this, this.#occludedOpacity, this.#renderOrder);
      this.add(this.#back);
    }
  }
}
