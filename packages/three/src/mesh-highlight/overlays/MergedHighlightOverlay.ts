// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// CONSTANTS
const kXrayRenderOrder = 999;

export interface MergedHighlightOverlayOptions {
  /**
   * Parent for the world-space merged geometry.
   */
  parent: THREE.Object3D;
  /**
   * Must contain at least one mesh.
   */
  targets: THREE.Mesh[];
  color: THREE.ColorRepresentation;
  opacity?: number;
  /**
   * Line width. Most WebGL backends clamp it to `1`.
   */
  linewidth?: number;
  xray?: boolean;
}

export class MergedHighlightOverlay {
  readonly object: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;

  constructor(
    options: MergedHighlightOverlayOptions
  ) {
    const { parent, targets, color, opacity = 1, linewidth = 1, xray = false } = options;

    const outlines = targets.map((target) => {
      target.updateWorldMatrix(true, false);

      return new THREE.EdgesGeometry(target.geometry)
        .applyMatrix4(target.matrixWorld);
    });
    const merged = mergeGeometries(outlines, false);
    for (const outline of outlines) {
      outline.dispose();
    }

    this.object = new THREE.LineSegments(
      merged,
      new THREE.LineBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
        linewidth,
        depthTest: !xray,
        depthWrite: !xray
      })
    );
    this.object.renderOrder = xray ? kXrayRenderOrder : 1;
    parent.add(this.object);
  }

  dispose(): void {
    this.object.removeFromParent();
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
