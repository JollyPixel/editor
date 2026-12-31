// Import Third-party Dependencies
import type { ScriptDocument } from "@jolly-pixel/asset.script/client";
import {
  EditorRuntime,
  type EditorContext
} from "@jolly-pixel/editor.host";
import { loadShader } from "@jolly-pixel/scripting/three";
import {
  readDetail,
  type JollyChangeDetail,
  type JollyOption
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/select";
import {
  Teardown,
  errorMessage
} from "@jolly-pixel/utils";

// Import Internal Dependencies
import { SourceCompilation } from "../../compilation/SourceCompilation.ts";
import "./ShaderOutput.ts";
import { ShaderPreviewMemory } from "./ShaderPreviewMemory.ts";
import { ShaderPreviewScene } from "./ShaderPreviewScene.ts";
import {
  MAX_PLANE_SEGMENTS,
  PREVIEW_GEOMETRIES,
  PREVIEW_SIZES,
  type PreviewGeometry,
  type PreviewSize,
  type ShaderPreviewSetup
} from "./ShaderPreviewSetup.ts";

export interface ShaderPreviewOptions {
  document: ScriptDocument;
  name: string;
  assetId: string;
  context: Pick<EditorContext, "logger" | "preferences">;
}

// CONSTANTS
const kGeometryLabels = {
  sphere: "Sphere",
  box: "Box",
  plane: "Plane",
  torus: "Torus",
  cylinder: "Cylinder",
  capsule: "Capsule"
} satisfies Record<PreviewGeometry, string>;
const kGeometries: JollyOption<PreviewGeometry>[] = PREVIEW_GEOMETRIES.map((geometry) => {
  return {
    value: geometry,
    label: kGeometryLabels[geometry]
  };
});
const kSizes: JollyOption<PreviewSize>[] = PREVIEW_SIZES.map((size) => {
  return {
    value: size,
    label: `×${size}`
  };
});

type PreviewSelect = HTMLElementTagNameMap["jolly-select"];

export async function bindShaderPreview(
  options: ShaderPreviewOptions
): Promise<() => void> {
  const { document, name, assetId, context } = options;
  const view = window.document.querySelector<HTMLElement>("#shader-preview");
  const canvas = view?.querySelector("canvas") ?? null;
  const output = view?.querySelector("jolly-shader-output") ?? null;
  const geometry = view?.querySelector<PreviewSelect>("jolly-select.preview-geometry") ?? null;
  const size = view?.querySelector<PreviewSelect>("jolly-select.preview-size") ?? null;
  const plane = view?.querySelector<HTMLElement>(".preview-plane") ?? null;
  if (
    plane === null ||
    view === null ||
    canvas === null ||
    output === null ||
    geometry === null ||
    size === null
  ) {
    throw new Error("bindShaderPreview: the page is missing a shader preview pane.");
  }

  const teardown = new Teardown();
  try {
    view.hidden = false;
    teardown.defer(() => {
      view.hidden = true;
    });

    const editorRuntime = await EditorRuntime.create(canvas, {
      logger: context.logger
    });
    teardown.defer(() => editorRuntime.dispose());
    const memory = new ShaderPreviewMemory({
      preferences: context.preferences,
      assetId
    });
    const scene = new ShaderPreviewScene({
      preferences: context.preferences,
      setup: memory.recall()
    });
    await editorRuntime.load(scene);

    plane.hidden = scene.setup.geometry !== "plane";
    teardown.defer(bindPlane(plane, scene, memory));

    teardown.defer(
      bindSelect(geometry, kGeometries, scene.setup.geometry, (kind) => {
        present(scene, memory, scene.setup.reshape(kind));
        plane.hidden = kind !== "plane";
      })
    );
    teardown.defer(
      bindSelect(size, kSizes, scene.setup.size, (scale) => {
        present(scene, memory, scene.setup.rescale(scale));
      })
    );

    const compilation = new SourceCompilation({
      document,
      name: () => name,
      load: loadShader,
      compiled: async(shader, signal) => {
        const build = await scene.build(shader);
        if (!signal.aborted) {
          scene.show(shader);
          output.state = {
            kind: "built",
            ...build
          };
        }
      },
      failed: (error) => {
        output.state = {
          kind: "failed",
          message: errorMessage(error)
        };
      }
    });
    teardown.defer(() => compilation.dispose());

    return () => teardown.run();
  }
  catch (error) {
    throw teardown.unwind(error);
  }
}

function bindPlane(
  plane: HTMLElement,
  scene: ShaderPreviewScene,
  memory: ShaderPreviewMemory
): () => void {
  function field(
    name: string
  ): HTMLInputElement {
    const input = plane.querySelector<HTMLInputElement>(`[name=${name}]`);
    if (input === null) {
      throw new Error(`Missing preview plane field: ${name}`);
    }

    return input;
  }

  const width = field("widthSegments");
  const height = field("heightSegments");
  const upright = field("upright");

  function syncPlane(): void {
    const setup = scene.setup.plane;
    width.valueAsNumber = setup.widthSegments;
    height.valueAsNumber = setup.heightSegments;
    upright.checked = setup.upright;
  }

  function updatePlane(): void {
    if (width.validity.valid && height.validity.valid) {
      present(scene, memory, scene.setup.configurePlane({
        widthSegments: width.valueAsNumber,
        heightSegments: height.valueAsNumber,
        upright: upright.checked
      }));
    }
    syncPlane();
  }

  width.max = String(MAX_PLANE_SEGMENTS);
  height.max = String(MAX_PLANE_SEGMENTS);
  syncPlane();
  plane.addEventListener("change", updatePlane);

  return () => plane.removeEventListener("change", updatePlane);
}

function present(
  scene: ShaderPreviewScene,
  memory: ShaderPreviewMemory,
  setup: ShaderPreviewSetup
): void {
  scene.setup = setup;
  memory.remember(setup);
}

function bindSelect<TValue>(
  select: PreviewSelect,
  options: JollyOption<TValue>[],
  initial: TValue,
  apply: (value: TValue) => void
): () => void {
  function onChange(
    event: Event
  ): void {
    const detail = readDetail<JollyChangeDetail<TValue>>(event);
    if (detail !== null) {
      select.value = detail.value;
      apply(detail.value);
    }
  }

  select.options = options;
  select.value = initial;
  select.addEventListener("jolly-change", onChange);

  return () => select.removeEventListener("jolly-change", onChange);
}
