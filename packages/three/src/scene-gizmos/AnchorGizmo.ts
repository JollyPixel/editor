// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { GIZMO_SELECTED_COLOR } from "./GizmoIcon.ts";

export interface AnchorGizmoOptions {
  /**
   * @default "#6bc4f5"
   */
  color?: THREE.ColorRepresentation;
  /**
   * @default "#f5c46b"
   */
  selectedColor?: THREE.ColorRepresentation;
}

// CONSTANTS
const kDefaultColor = "#6bc4f5";
const kSize = 0.15;
const kAxisLength = 0.35;
const kRenderOrder = 999;
const kScale = new THREE.Vector3();

export class AnchorGizmo extends THREE.Group {
  readonly #color: THREE.Color;
  readonly #selectedColor: THREE.Color;
  readonly #shape: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshBasicMaterial>;
  readonly #axes = new THREE.AxesHelper(kAxisLength);
  #selected = false;

  constructor(
    options: AnchorGizmoOptions = {}
  ) {
    super();
    const {
      color = kDefaultColor,
      selectedColor = GIZMO_SELECTED_COLOR
    } = options;
    this.#color = new THREE.Color(color);
    this.#selectedColor = new THREE.Color(selectedColor);
    this.#shape = new THREE.Mesh(
      new THREE.OctahedronGeometry(kSize),
      new THREE.MeshBasicMaterial({
        color: this.#color,
        wireframe: true,
        depthTest: false,
        transparent: true
      })
    );
    const axesMaterial = this.#axes.material;
    if (!Array.isArray(axesMaterial)) {
      axesMaterial.depthTest = false;
      axesMaterial.transparent = true;
    }
    this.#shape.renderOrder = kRenderOrder;
    this.#axes.renderOrder = kRenderOrder;
    this.add(this.#shape, this.#axes);
  }

  get selected(): boolean {
    return this.#selected;
  }

  set selected(
    selected: boolean
  ) {
    this.#selected = selected;
    this.#shape.material.color.copy(
      selected ? this.#selectedColor : this.#color
    );
  }

  update(
    matrixWorld: THREE.Matrix4
  ): void {
    matrixWorld.decompose(this.position, this.quaternion, kScale);
  }

  override dispose(): void {
    this.#shape.geometry.dispose();
    this.#shape.material.dispose();
    this.#axes.dispose();
  }
}
