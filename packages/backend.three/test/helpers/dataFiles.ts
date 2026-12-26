// Import Third-party Dependencies
import * as THREE from "three/webgpu";

export function dataFiles(
  files: Record<string, string>
): THREE.LoadingManager {
  const urls = new Map(Object.entries(files).map(([path, content]) => [
    path,
    `data:application/octet-stream;base64,${btoa(content)}`
  ]));

  return new THREE.LoadingManager().setURLModifier(
    (url) => urls.get(url.replace("/./", "/")) ?? url
  );
}
