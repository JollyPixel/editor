// Import Third-party Dependencies
import type {
  JSHandle,
  Page
} from "@playwright/test";
import type {
  Mesh,
  Object3D,
  Vector3Like
} from "three";
import { nextFrames } from "@jolly-pixel/e2e/editor";

// Import Internal Dependencies
import type { VoxelModelEditor } from "#src/boot/VoxelModelEditor.ts";
import {
  toClientPoint,
  type ScreenPoint,
  type ViewSnapshot
} from "./projection.ts";
import { resolveEditor } from "./scene.ts";

// CONSTANTS
const kCenter = { x: 0, y: 0, z: 0 };

export type Axis = "X" | "Y" | "Z";

function viewSnapshot(
  editor: JSHandle<VoxelModelEditor>
): Promise<ViewSnapshot> {
  return editor.evaluate(({ editing, runtime }) => {
    const { camera } = editing.gizmo.controls;
    const { left, top, width, height } = runtime.world.renderer.canvas.getBoundingClientRect();
    camera.updateMatrixWorld(true);

    return {
      projection: camera.projectionMatrix.toArray(),
      world: camera.matrixWorld.toArray(),
      bounds: { left, top, width, height }
    };
  });
}

export async function blockPoint(
  page: Page,
  name: string,
  offset: Vector3Like = kCenter
): Promise<ScreenPoint> {
  const editor = await resolveEditor(page);

  const point = await editor.evaluate(({ editing }, blockName) => {
    const block = [...editing.blocks.values()]
      .find((candidate) => candidate.name === blockName);
    if (block === undefined) {
      throw new Error(`No block named '${blockName}'.`);
    }

    block.mesh.updateWorldMatrix(true, false);
    const { x, y, z } = block.mesh.getWorldPosition(block.mesh.position.clone());

    return { x, y, z };
  }, name);

  return toClientPoint(await viewSnapshot(editor), {
    x: point.x + offset.x,
    y: point.y + offset.y,
    z: point.z + offset.z
  });
}

export async function gizmoHandlePoints(
  page: Page,
  axis: Axis
): Promise<[ScreenPoint, ScreenPoint]> {
  const editor = await resolveEditor(page);
  await page.waitForFunction(({ editing }) => {
    const { gizmo } = editing;

    return gizmo.controls.target !== null;
  }, editor);
  await nextFrames(page);

  const points = await editor.evaluate(({ editing }, axisName) => {
    const kDragRatio = 3;
    const { gizmo } = editing;
    const { controls } = gizmo;
    const { helper } = controls;

    function isMesh(
      object: Object3D | undefined
    ): object is Mesh {
      return object !== undefined && "isMesh" in object;
    }
    const handleName = [
      "transform-handle",
      controls.mode,
      axisName.toLowerCase(),
      "positive"
    ].join("-");
    const picker = helper
      .getObjectByName(handleName)
      ?.getObjectByName("transform-handle-picker");
    if (!isMesh(picker)) {
      throw new Error(`No picker mesh under '${handleName}'.`);
    }

    helper.updateMatrixWorld(true);
    const origin = helper.position.clone()
      .setFromMatrixPosition(helper.matrixWorld);
    picker.geometry.computeBoundingBox();
    const { boundingBox } = picker.geometry;
    if (boundingBox === null) {
      throw new Error(`Picker '${handleName}' has no bounding box.`);
    }

    const grab = picker.localToWorld(
      boundingBox.getCenter(picker.position.clone())
    );
    const reach = grab.sub(origin);

    function worldPointAt(
      ratio: number
    ): Vector3Like {
      const { x, y, z } = origin.clone().addScaledVector(reach, ratio);

      return { x, y, z };
    }

    return [worldPointAt(1), worldPointAt(kDragRatio)];
  }, axis);
  const view = await viewSnapshot(editor);

  return [
    toClientPoint(view, points[0]),
    toClientPoint(view, points[1])
  ];
}
