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
const kAxesPositions = [
  0, 0, 0, kAxisLength, 0, 0,
  0, 0, 0, 0, kAxisLength, 0,
  0, 0, 0, 0, 0, kAxisLength
];
const kAxesColors = [
  1, 0, 0, 1, 0.6, 0,
  0, 1, 0, 0.6, 1, 0,
  0, 0, 1, 0, 0.6, 1
];
const kRenderOrder = 999;
const kScale = new THREE.Vector3();

export class AnchorGizmo extends THREE.Group {
  readonly #color: THREE.Color;
  readonly #selectedColor: THREE.Color;
  readonly #lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  readonly #colors: THREE.Float32BufferAttribute;
  readonly #shapeVertices: number;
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

    const octahedron = new THREE.OctahedronGeometry(kSize);
    const edges = new THREE.EdgesGeometry(octahedron);
    const shape = edges.getAttribute("position");
    octahedron.dispose();
    edges.dispose();
    this.#shapeVertices = shape.count;
    this.#colors = new THREE.Float32BufferAttribute(
      [...shape.array, ...kAxesColors],
      3
    );
    const geometry = new THREE.BufferGeometry()
      .setAttribute("position", new THREE.Float32BufferAttribute(
        [...shape.array, ...kAxesPositions],
        3
      ))
      .setAttribute("color", this.#colors);
    this.#lines = new THREE.LineSegments(
      geometry,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        toneMapped: false,
        depthTest: false,
        transparent: true
      })
    );
    this.#lines.renderOrder = kRenderOrder;
    this.#paintShape(this.#color);
    this.add(this.#lines);
  }

  get selected(): boolean {
    return this.#selected;
  }

  set selected(
    selected: boolean
  ) {
    this.#selected = selected;
    this.#paintShape(selected ? this.#selectedColor : this.#color);
  }

  update(
    matrixWorld: THREE.Matrix4
  ): void {
    matrixWorld.decompose(this.position, this.quaternion, kScale);
  }

  override dispose(): void {
    this.#lines.geometry.dispose();
    this.#lines.material.dispose();
  }

  #paintShape(
    color: THREE.Color
  ): void {
    for (let vertex = 0; vertex < this.#shapeVertices; vertex++) {
      this.#colors.setXYZ(vertex, color.r, color.g, color.b);
    }
    this.#colors.needsUpdate = true;
  }
}
