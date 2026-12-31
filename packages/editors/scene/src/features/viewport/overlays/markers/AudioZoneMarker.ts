// Import Third-party Dependencies
import type {
  AudioZoneComponent,
  AudioZoneShape
} from "@jolly-pixel/backend.three";
import {
  GIZMO_SELECTED_COLOR,
  HaloLines,
  polylineSegments
} from "@jolly-pixel/three";
import * as THREE from "three";

// Import Internal Dependencies
import type { ComponentHelper } from "./ComponentHelper.ts";

// CONSTANTS
const kCircleSegments = 48;
const kZoneWorld = new THREE.Matrix4();

class ZoneOutline extends HaloLines {
  selected = false;
}

export class AudioZoneMarker implements ComponentHelper {
  readonly root: ZoneOutline;
  readonly bounds = (): THREE.Box3 => {
    const { actor, shape } = this.#component;

    return shape.toBox3().applyMatrix4(
      kZoneWorld.fromArray(actor.transform.global.matrix)
    );
  };

  #component: AudioZoneComponent;
  #shape: AudioZoneShape | null = null;
  #color = "";

  constructor(
    component: AudioZoneComponent
  ) {
    this.#component = component;
    this.root = new ZoneOutline(component.settings.color);
    this.root.matrixAutoUpdate = false;
  }

  sync(): void {
    const { root } = this;
    const { actor, settings, shape } = this.#component;
    const color = root.selected ? GIZMO_SELECTED_COLOR : settings.color;
    if (color !== this.#color) {
      this.#color = color;
      root.paint(color);
    }
    if (shape !== this.#shape) {
      this.#shape = shape;
      root.drawSegments(
        shape.settings.shape === "box" ?
          boxEdges(shape.settings.size) :
          sphereCircles(shape.settings.radius)
      );
    }
    root.matrix.fromArray(actor.transform.global.matrix);
    root.matrixWorldNeedsUpdate = true;
  }

  dispose(): void {
    this.root.dispose();
  }
}

function boxEdges(
  size: THREE.Vector3Like
): ArrayLike<number> {
  const box = new THREE.BoxGeometry(size.x, size.y, size.z);
  const edges = new THREE.EdgesGeometry(box);
  box.dispose();

  return edges.getAttribute("position").array;
}

function sphereCircles(
  radius: number
): number[] {
  const circle = new THREE.EllipseCurve(0, 0, radius, radius).getPoints(kCircleSegments);

  return [
    ...polylineSegments(circle.map(({ x, y }) => new THREE.Vector3(x, y, 0))),
    ...polylineSegments(circle.map(({ x, y }) => new THREE.Vector3(x, 0, y))),
    ...polylineSegments(circle.map(({ x, y }) => new THREE.Vector3(0, x, y)))
  ];
}
