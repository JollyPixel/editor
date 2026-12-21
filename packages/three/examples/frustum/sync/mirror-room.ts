// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  color,
  mix,
  nodeObject,
  reflector,
  smoothstep,
  uv
} from "three/tsl";

// CONSTANTS
const kHeight = 8;
const kSamples = 4;
const kTint = new THREE.Color("#7fa6b2");
const kTintStrength = 0.12;
const kFadeStart = 0.35;
const kMirrorLayer = 1;
const kWallLayer = 2;
const kWalls = [
  { x: 0, z: -1, rotationY: 0 },
  { x: 0, z: 1, rotationY: Math.PI },
  { x: -1, z: 0, rotationY: Math.PI / 2 },
  { x: 1, z: 0, rotationY: -Math.PI / 2 }
] as const;

export interface MirrorRoomOptions {
  size: number;
  backdrop: THREE.ColorRepresentation;
}

export interface MirrorRoom {
  group: THREE.Group;
  showOnlyInMirrors: (object: THREE.Object3D) => void;
}

export function createMirrorRoom(
  camera: THREE.Camera,
  options: MirrorRoomOptions
): MirrorRoom {
  const { size, backdrop } = options;

  const backdropColor = new THREE.Color(backdrop);
  const group = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(size, kHeight);

  for (const wall of kWalls) {
    const reflection = reflector({
      resolutionScale: 1,
      samples: kSamples,
      bounces: false
    });
    const material = new THREE.MeshBasicNodeMaterial();
    material.colorNode = mix(
      mix(
        nodeObject(reflection).rgb,
        color(kTint),
        kTintStrength
      ),
      color(backdropColor),
      smoothstep(kFadeStart, 1, uv().y)
    );

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(
      wall.x * size / 2,
      kHeight / 2,
      wall.z * size / 2
    );
    mesh.rotation.y = wall.rotationY;
    mesh.layers.set(kWallLayer);
    mesh.add(reflection.target);
    group.add(mesh);

    const virtualCamera = reflection.reflector.getVirtualCamera(camera);
    virtualCamera.layers.enable(kMirrorLayer);
    virtualCamera.layers.disable(kWallLayer);
  }

  camera.layers.enable(kWallLayer);

  return {
    group,
    showOnlyInMirrors(object) {
      object.traverse((child) => child.layers.set(kMirrorLayer));
    }
  };
}
