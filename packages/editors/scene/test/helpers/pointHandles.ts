// Import Third-party Dependencies
import * as THREE from "three";
import type { SceneDocument } from "@jolly-pixel/asset.scene/client";
import type { SceneComponentKind } from "@jolly-pixel/asset.scene/contract";
import { Mouse } from "@jolly-pixel/controls";
import {
  ScriptDefinition,
  type ScriptData,
  type Systems
} from "@jolly-pixel/ecs";
import { AnchorGizmo } from "@jolly-pixel/three";

// Import Internal Dependencies
import { PointHandles } from "#src/features/viewport/PointHandles.ts";
import { ViewportClick } from "#src/features/viewport/ViewportClick.ts";
import { createSceneComponents } from "./sceneComponents.ts";
import { createSceneEditing } from "./sceneEditing.ts";

// CONSTANTS
const kCanvasSize = 800;
const kRoute: SceneComponentKind<ScriptData> = {
  definition: new ScriptDefinition(),
  label: "Route",
  category: "logic",
  form: () => [
    {
      control: "properties",
      path: ["properties"],
      label: "Properties",
      declared: ["start", "end"].map((key) => {
        return {
          key,
          type: "Vector3",
          gizmo: "point",
          label: key,
          description: "",
          default: null
        };
      })
    }
  ]
};

export function createHandles(
  level: SceneDocument,
  scenes: Record<string, SceneDocument> = {}
) {
  const editing = createSceneEditing(level, {
    scenes,
    components: createSceneComponents(["route", { components: [kRoute] }])
  });
  const { scene, selection } = editing;
  const world: Systems.World = editing.world;
  const canvas = document.createElement("canvas");
  canvas.getBoundingClientRect = () => new window.DOMRect(0, 0, kCanvasSize, kCanvasSize);
  Object.defineProperties(canvas, {
    clientWidth: { value: kCanvasSize },
    clientHeight: { value: kCanvasSize }
  });
  const mouse = new Mouse({ canvas });
  mouse.connect();
  Object.assign(world, {
    renderer: { canvas },
    input: {
      mouse,
      keyboard: {
        isDown: () => false,
        wasJustPressed: () => false
      }
    }
  });
  const threeCamera = new THREE.PerspectiveCamera(90, 1, 0.1, 100);
  threeCamera.position.z = 4;
  threeCamera.updateMatrixWorld();
  const handles = world.createActor("point-handles").addComponentAndGet(PointHandles, {
    ...editing,
    flyControls: { camera: { threeCamera }, enabled: true },
    assets: { resolve: () => null }
  });
  const click = new ViewportClick(world.createActor("viewport-click"), {
    ...editing,
    flyControls: { camera: { threeCamera }, enterOrbitFocus: () => undefined },
    targets: editing.live,
    locks: level.tree,
    points: handles,
    anchors: { pick: () => null },
    mover: {
      dragging: false,
      begin: () => false,
      move: () => undefined,
      end: () => undefined,
      cancel: () => undefined
    },
    tools: [handles]
  });
  function markers(): AnchorGizmo[] {
    return scene.children.filter((child) => child instanceof AnchorGizmo);
  }
  function send(
    type: "down" | "move" | "up",
    x: number
  ): void {
    scene.updateMatrixWorld(true);
    const init = {
      bubbles: true,
      button: 0,
      clientX: (kCanvasSize / 2) + (x * 100),
      clientY: kCanvasSize / 2
    };
    canvas.dispatchEvent(new PointerEvent(`pointer${type}`, { ...init, pointerId: 1 }));
    canvas.dispatchEvent(Object.defineProperties(new MouseEvent(`mouse${type}`, init), {
      offsetX: { value: init.clientX },
      offsetY: { value: init.clientY }
    }));
    mouse.update();
    click.update();
  }

  return {
    ...editing,
    world,
    level,
    handles,
    markers,
    marked: () => markers().map(({ position, selected }) => [position.x, selected]),
    click(
      x: number
    ): void {
      send("move", x);
      send("down", x);
      send("up", x);
    },
    drag(
      from: number,
      to: number
    ): void {
      send("move", from);
      send("down", from);
      send("move", (from + to) / 2);
      send("move", to);
      send("up", to);
    },
    focus: (componentId: string) => selection.focus({ ownerId: "platform", componentId })
  };
}
