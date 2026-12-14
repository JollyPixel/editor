// Import Third-party Dependencies
import * as THREE from "three";

// CONSTANTS
const kUnitScale = new THREE.Vector3(1, 1, 1);
const kOrigin = new THREE.Vector3();
const kAnchorInverse = new THREE.Matrix4();
const kFrame = new THREE.Matrix4();
const kFrameScale = new THREE.Vector3();

export class BlockNode extends THREE.Group {
  #effectiveScale = new THREE.Vector3(1, 1, 1);

  static inheritedScale(
    parent: THREE.Object3D | null
  ): Readonly<THREE.Vector3Like> {
    return parent instanceof BlockNode ? parent.effectiveScale : kUnitScale;
  }

  static frame(
    anchor: Readonly<THREE.Vector3Like>,
    rotation: THREE.Quaternion,
    scale: Readonly<THREE.Vector3Like>,
    target = new THREE.Matrix4()
  ): THREE.Matrix4 {
    kAnchorInverse.makeScale(inverseOrOne(anchor.x), inverseOrOne(anchor.y), inverseOrOne(anchor.z));
    kFrame.compose(kOrigin, rotation, kFrameScale.copy(anchor).multiply(scale));

    return target.multiplyMatrices(kAnchorInverse, kFrame);
  }

  override updateMatrix(): void {
    const anchor = BlockNode.inheritedScale(this.parent);
    this.#effectiveScale.copy(anchor).multiply(this.scale);

    BlockNode.frame(anchor, this.quaternion, this.scale, this.matrix).setPosition(this.position);
    this.matrixWorldNeedsUpdate = true;
  }

  get effectiveScale(): Readonly<THREE.Vector3Like> {
    return this.#effectiveScale;
  }
}

function inverseOrOne(
  value: number
): number {
  return value === 0 ? 1 : 1 / value;
}
