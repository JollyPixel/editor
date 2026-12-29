// Import Third-party Dependencies
import * as THREE from "three/webgpu";

export async function decodeTexture(
  bytes: Uint8Array
): Promise<THREE.Texture<HTMLImageElement>> {
  const url = URL.createObjectURL(new Blob([bytes.slice()]));
  try {
    const texture = await new THREE.TextureLoader().loadAsync(url);
    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
  }
  catch (error) {
    throw new Error("The image cannot be read.", { cause: error });
  }
  finally {
    URL.revokeObjectURL(url);
  }
}
