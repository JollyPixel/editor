// Import Third-party Dependencies
import type { SceneComponentPackage } from "@jolly-pixel/asset.scene/contract";

// Import Internal Dependencies
import { CAMERA_KIND } from "./camera.ts";
import { FONT_ASSETS } from "./fonts.ts";
import { LIGHT_KIND } from "./light.ts";
import { MESH_KIND } from "./mesh.ts";
import { POINTS_KIND } from "./points.ts";
import { RIGID_BODY_KIND } from "./rigidBody.ts";
import { TEXT_KIND } from "./text.ts";
import { TEXTURE_ASSETS } from "./textures.ts";

// CONSTANTS
export const BUILT_IN_PACKAGE = "@jolly-pixel/editor.scene";
export const BUILT_IN_COMPONENTS: SceneComponentPackage = {
  components: [CAMERA_KIND, LIGHT_KIND, MESH_KIND, TEXT_KIND, RIGID_BODY_KIND, POINTS_KIND],
  assets: [FONT_ASSETS, TEXTURE_ASSETS]
};
