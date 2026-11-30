// Import Third-party Dependencies
import type * as THREE from "three/webgpu";

// Import Internal Dependencies
import { isSplitBlended } from "../shading/blendedPhase.ts";

export type SceneTransparency = "none" | "blended" | "split";

interface BlendedMaterial {
  transparent: boolean;
  transmission?: number;
  transmissionNode?: { isNode?: boolean; } | null;
  backdropNode?: { isNode?: boolean; } | null;
}

export class TransparentScan {
  #pending: THREE.Object3D[] = [];

  scan(
    root: THREE.Object3D
  ): SceneTransparency {
    const pending = this.#pending;
    pending.push(root);
    let transparency: SceneTransparency = "none";
    try {
      while (pending.length > 0) {
        const object = pending.pop()!;
        if (!object.visible) {
          continue;
        }
        transparency = drawnTransparency(object, transparency);
        if (transparency === "split") {
          return transparency;
        }
        for (const child of object.children) {
          pending.push(child);
        }
      }

      return transparency;
    }
    finally {
      pending.length = 0;
    }
  }
}

function drawnTransparency(
  object: THREE.Object3D,
  current: SceneTransparency
): SceneTransparency {
  const { material } = object as { material?: BlendedMaterial | BlendedMaterial[]; };
  if (!Array.isArray(material)) {
    return withMaterial(material, current);
  }

  let transparency = current;
  for (const entry of material) {
    transparency = withMaterial(entry, transparency);
  }

  return transparency;
}

function withMaterial(
  material: BlendedMaterial | undefined,
  current: SceneTransparency
): SceneTransparency {
  if (
    material === undefined ||
    current === "split" ||
    !isTransparent(material)
  ) {
    return current;
  }

  return isSplitBlended(material) ? "split" : "blended";
}

function isTransparent(
  material: BlendedMaterial
): boolean {
  return material.transparent === true ||
    (material.transmission ?? 0) > 0 ||
    material.transmissionNode?.isNode === true ||
    material.backdropNode?.isNode === true;
}
