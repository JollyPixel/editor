// Import Third-party Dependencies
import type {
  CameraComponent,
  OrbitFlyControls
} from "@jolly-pixel/backend.three";

export interface ViewportFlyControls extends Pick<OrbitFlyControls, "enabled" | "enterOrbitFocus"> {
  readonly camera: Pick<CameraComponent, "threeCamera">;
}
