// Import Third-party Dependencies
import type {
  Locator,
  Page
} from "@playwright/test";
import type { Vector3Like } from "three";
import {
  pixelAt,
  type Pixel,
  type Point
} from "@jolly-pixel/e2e";
import { nextFrames } from "@jolly-pixel/e2e/editor";

export interface CameraPose {
  position: Vector3Like;
  pitch: number;
}

export class Viewport {
  readonly canvas: Locator;
  readonly #page: Page;

  constructor(
    page: Page
  ) {
    this.#page = page;
    this.canvas = page.locator("#game-container > canvas");
  }

  async pinCamera(
    pose: CameraPose
  ): Promise<void> {
    await this.#page.evaluate(({ position, pitch }) => {
      const editor = window.terrainEditor;
      if (editor === undefined) {
        throw new Error("The terrain editor is not mounted.");
      }
      const { flyControls } = editor.scene;
      const camera = flyControls.camera.threeCamera;
      const rotation = camera.rotation.clone().set(pitch, 0, 0, "YXZ");
      flyControls.teleport({
        position,
        quaternion: camera.quaternion.clone().setFromEuler(rotation)
      });
    }, pose);
    await nextFrames(this.#page);
  }

  async screenPoint(
    point: Vector3Like
  ): Promise<Point> {
    const client = await this.#page.evaluate((target) => {
      const editor = window.terrainEditor;
      if (editor === undefined) {
        throw new Error("The terrain editor is not mounted.");
      }
      const { scene } = editor;
      const camera = scene.flyControls.camera.threeCamera;
      const bounds = scene.world.renderer.canvas.getBoundingClientRect();
      camera.updateMatrixWorld(true);
      const ndc = camera.position.clone().copy(target).project(camera);
      if (ndc.z < -1 || ndc.z > 1) {
        return null;
      }

      return {
        x: bounds.left + (ndc.x + 1) / 2 * bounds.width,
        y: bounds.top + (1 - ndc.y) / 2 * bounds.height
      };
    }, point);
    if (client === null) {
      throw new Error("The point is outside the camera depth range.");
    }

    return client;
  }

  async pixel(
    point: Vector3Like
  ): Promise<Pixel> {
    const client = await this.screenPoint(point);
    await nextFrames(this.#page);

    return pixelAt(this.#page, client);
  }
}
