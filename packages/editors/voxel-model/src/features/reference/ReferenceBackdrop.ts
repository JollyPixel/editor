// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  modelWorldMatrix,
  positionGeometry,
  screenSize,
  vec4
} from "three/tsl";

// Import Internal Dependencies
import { RenderOrder } from "../../scene/renderOrder.ts";
import type {
  ReferenceImage,
  ReferenceImages,
  ReferencePicture
} from "./ReferenceImages.ts";

export interface ReferenceBackdropOptions {
  scene: THREE.Object3D;
  images: Pick<ReferenceImages, "image" | "picture" | "subscribe">;
  requestFrame: () => void;
}

export class ReferenceBackdrop {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicNodeMaterial>;

  #images: ReferenceBackdropOptions["images"];
  #requestFrame: () => void;
  #unsubscribe: () => void;

  constructor(
    options: ReferenceBackdropOptions
  ) {
    const { scene, images, requestFrame } = options;
    this.#images = images;
    this.#requestFrame = requestFrame;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      createBackdropMaterial()
    );
    this.mesh.name = "reference-image";
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = RenderOrder.reference;
    scene.add(this.mesh);
    this.#unsubscribe = images.subscribe("change", this.#update);
    this.#update();
  }

  dispose(): void {
    this.#unsubscribe();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  readonly #update = (): void => {
    const { image, picture } = this.#images;
    const visible = image !== null && image.shown && picture !== null;
    if (visible) {
      this.#place(image, picture);
    }
    if (visible || this.mesh.visible) {
      this.#requestFrame();
    }
    this.mesh.visible = visible;
  };

  #place(
    image: ReferenceImage,
    picture: ReferencePicture
  ): void {
    const height = image.height / 100;
    this.mesh.scale.set(height * picture.aspect, height, 1);
    this.mesh.position.set(image.x / 100, image.y / 100, 0);

    const { material } = this.mesh;
    material.opacity = image.opacity;
    if (material.map !== picture.map) {
      material.map = picture.map;
      material.needsUpdate = true;
    }
  }
}

function createBackdropMaterial(): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial({
    blending: THREE.CustomBlending,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false
  });
  const inViewportHeights = modelWorldMatrix.mul(vec4(positionGeometry, 1));
  material.vertexNode = vec4(
    inViewportHeights.x.mul(2).mul(screenSize.y).div(screenSize.x),
    inViewportHeights.y.mul(2),
    0.5,
    1
  );

  return material;
}
