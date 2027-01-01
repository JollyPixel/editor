// Import Third-party Dependencies
import * as THREE from "three";
import { intersectGround } from "@jolly-pixel/three";
import {
  floorVoxelPosition,
  resolveSurfaceCell,
  type VoxelCoord
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { ViewRay } from "../../../scene/camera/ViewRay.ts";
import { cellFaceStep } from "./cellFaceStep.ts";
import {
  firstCellAlong,
  type CellCrossing
} from "./firstCellAlong.ts";
import { CellFace } from "../model/CellFace.ts";

// CONSTANTS
const kSphere = new THREE.Sphere();
const kSpherePoint = new THREE.Vector3();
const kProbeStep = 1e-4;

export interface BrushAim {
  place: VoxelCoord;
  remove: VoxelCoord;
  face: CellFace | null;
  probe: VoxelCoord | null;
}

export interface BrushAimResolverOptions {
  camera: THREE.PerspectiveCamera;
  solid: THREE.Object3D;
  groundPlaneSize: number;
  maxDistance: number;
  skyRadius?: number;
}

export class BrushAimResolver {
  #camera: THREE.PerspectiveCamera;
  #solid: THREE.Object3D;
  #viewRay: ViewRay;
  #maxDistance: number;
  #skyRadius: number;
  #aim: BrushAim | null = null;
  #aimPointer = new THREE.Vector2(NaN, NaN);
  #aimView = new THREE.Matrix4();
  #aimDistance = 0;
  #recessed = false;

  constructor(
    options: BrushAimResolverOptions
  ) {
    this.#camera = options.camera;
    this.#solid = options.solid;
    this.#viewRay = new ViewRay({
      camera: options.camera,
      groundPlaneSize: options.groundPlaneSize
    });
    this.#maxDistance = options.maxDistance;
    this.#skyRadius = Math.max(0, options.skyRadius ?? 0);
  }

  get skyRadius(): number {
    return this.#skyRadius;
  }

  set skyRadius(
    value: number
  ) {
    this.#skyRadius = Math.max(0, value);
    this.#aimPointer.set(NaN, NaN);
  }

  invalidate(): void {
    this.#aimPointer.set(NaN, NaN);
  }

  resolve(
    pointer: THREE.Vector2
  ): BrushAim | null {
    if (this.#holdsAim(pointer)) {
      return this.#aim;
    }

    this.#aimPointer.copy(pointer);
    this.#aimView.copy(this.#camera.matrixWorld);
    this.#aim = this.#castAim(pointer);

    return this.#aim;
  }

  resolvePlacement(
    pointer: THREE.Vector2,
    canMerge: (position: VoxelCoord) => boolean
  ): BrushAim | null {
    const aim = this.resolve(pointer);
    if (aim === null || !this.#recessed || !canMerge(aim.remove)) {
      return aim;
    }

    return {
      ...aim,
      place: aim.remove
    };
  }

  firstCellAlong(
    pointer: THREE.Vector2,
    matches: (cell: VoxelCoord) => boolean
  ): CellCrossing | null {
    this.resolve(pointer);

    return firstCellAlong(
      this.#viewRay.aim(pointer),
      this.#aimDistance,
      matches
    );
  }

  #holdsAim(
    pointer: THREE.Vector2
  ): boolean {
    return this.#aimPointer.equals(pointer) &&
      this.#aimView.equals(this.#camera.matrixWorld);
  }

  #castAim(
    pointer: THREE.Vector2
  ): BrushAim | null {
    this.#recessed = false;
    const hit = this.#viewRay.cast(this.#solid, pointer);
    if (
      hit === null ||
      hit.distance > this.#maxDistance
    ) {
      this.#aimDistance = this.#maxDistance;

      return this.#skyAim();
    }

    this.#aimDistance = hit.distance;

    if (hit.ground) {
      const ground = resolveSurfaceCell(
        hit.point,
        hit.normal,
        "front"
      );

      return {
        place: ground,
        remove: ground,
        face: CellFace.NegY,
        probe: null
      };
    }

    const cell = resolveSurfaceCell(
      hit.point,
      hit.normal,
      "back"
    );

    const front = floorVoxelPosition({
      x: hit.point.x + (hit.normal.x * kProbeStep),
      y: hit.point.y + (hit.normal.y * kProbeStep),
      z: hit.point.z + (hit.normal.z * kProbeStep)
    });
    this.#recessed = front.x === cell.x && front.y === cell.y && front.z === cell.z;

    const face = CellFace.fromDirection(
      cellFaceStep(this.#viewRay.ray, cell) ?? hit.normal
    );

    return {
      place: this.#resolvePlacementCell(
        cell,
        hit.point,
        hit.normal
      ),
      remove: cell,
      face,
      probe: {
        x: hit.point.x - (hit.normal.x * kProbeStep),
        y: hit.point.y - (hit.normal.y * kProbeStep),
        z: hit.point.z - (hit.normal.z * kProbeStep)
      }
    };
  }

  #skyAim(): BrushAim | null {
    const radius = Math.min(this.#skyRadius, this.#maxDistance);
    if (radius <= 0) {
      return null;
    }

    kSphere.set(this.#camera.position, radius);
    const point = this.#viewRay.ray.intersectSphere(
      kSphere,
      kSpherePoint
    );
    if (point === null) {
      return null;
    }

    const cell = floorVoxelPosition(point);

    return {
      place: cell,
      remove: cell,
      face: null,
      probe: null
    };
  }

  aimAtHeight(
    pointer: THREE.Vector2,
    height: number
  ): VoxelCoord | null {
    const hit = intersectGround(this.#viewRay.aim(pointer), {
      height: height + 0.5,
      maxDistance: this.#maxDistance
    });

    return hit === null ? null : {
      ...floorVoxelPosition(hit.point),
      y: height
    };
  }

  #resolvePlacementCell(
    cell: VoxelCoord,
    point: THREE.Vector3,
    normal: THREE.Vector3
  ): VoxelCoord {
    const step = cellFaceStep(
      this.#viewRay.ray,
      cell
    );
    if (step === null) {
      return resolveSurfaceCell(
        point,
        normal,
        "front"
      );
    }

    return {
      x: cell.x + step.x,
      y: cell.y + step.y,
      z: cell.z + step.z
    };
  }
}
