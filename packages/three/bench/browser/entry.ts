// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  COMPONENTS,
  type MountedComponent
} from "./components.ts";
import {
  createRenderer,
  Stage
} from "./Stage.ts";

// CONSTANTS
const kWarmupFrames = 8;
const kRendersPerSample = 10;

export interface ComponentRow {
  task: string;
  draws: number;
  triangles: number;
  meshes: number;
  materials: number;
  geometries: number;
  "still (µs)": number;
  "orbit (µs)": number;
  "gpu (µs)": number | null;
}

interface FrameCounts {
  draws: number;
  triangles: number;
}

class ComponentProbe {
  #stage: Stage;
  #component: MountedComponent;
  #parents: Map<THREE.Object3D, THREE.Object3D>;
  #shown = true;

  constructor(
    stage: Stage,
    component: MountedComponent
  ) {
    this.#stage = stage;
    this.#component = component;
    this.#parents = new Map(
      component.objects.map((object) => [object, object.parent ?? stage.scene])
    );
    this.show(true);
  }

  show(
    shown: boolean
  ): void {
    this.#shown = shown;
    for (const [object, parent] of this.#parents) {
      if (shown) {
        parent.add(object);
      }
      else {
        object.removeFromParent();
      }
    }
    this.#component.show?.(shown);
  }

  render(): void {
    const { renderer, scene, camera } = this.#stage;
    this.#stage.beginFrame();
    if (this.#shown) {
      this.#component.update?.();
      if (this.#component.render !== undefined) {
        this.#component.render();

        return;
      }
    }
    renderer.render(scene, camera);
  }

  async settle(): Promise<void> {
    for (const shown of [false, true]) {
      this.show(shown);
      for (let frame = 0; frame < kWarmupFrames; frame++) {
        for (let index = 0; index < kRendersPerSample; index++) {
          this.#stage.orbit();
          this.render();
        }
        await new Promise(requestAnimationFrame);
      }
    }
    this.#stage.resetCamera();
  }

  count(
    shown: boolean
  ): FrameCounts {
    const { info } = this.#stage.renderer;
    this.show(shown);
    info.autoReset = false;
    info.reset();
    this.render();
    info.autoReset = true;

    return {
      draws: info.render.drawCalls,
      triangles: info.render.triangles
    };
  }

  async sample(
    shown: boolean,
    orbits: boolean
  ): Promise<number> {
    this.show(shown);
    this.#stage.resetCamera();
    this.render();
    await this.#stage.backend.device.queue.onSubmittedWorkDone();

    const start = performance.now();
    for (let index = 0; index < kRendersPerSample; index++) {
      if (orbits) {
        this.#stage.orbit();
      }
      this.render();
    }

    return (performance.now() - start) * 1000 / kRendersPerSample;
  }

  async sampleGpu(
    shown: boolean
  ): Promise<number> {
    const { renderer, backend } = this.#stage;
    this.show(shown);
    this.#stage.resetCamera();
    await renderer.resolveTimestampsAsync("render");
    for (let index = 0; index < kRendersPerSample; index++) {
      this.render();
    }
    await renderer.resolveTimestampsAsync("render");

    const durations = new Map<string, number>();
    const { timestamps } = backend.timestampQueryPool.render;
    for (const [uid, duration] of timestamps) {
      const frame = uid.slice(uid.lastIndexOf(":"));
      durations.set(frame, (durations.get(frame) ?? 0) + duration);
    }

    return median([...durations.values()]) * 1000;
  }
}

const sharedRenderer = createRenderer();

async function measure(
  task: string,
  samples: number
): Promise<ComponentRow> {
  const stage = new Stage(await sharedRenderer);
  const { backend } = stage;
  const component = COMPONENTS[task](stage);
  const probe = new ComponentProbe(stage, component);
  const timestamps = backend.trackTimestamp;
  backend.trackTimestamp = false;
  await probe.settle();

  const without = probe.count(false);
  const withComponent = probe.count(true);
  const meshes = new Set<THREE.Object3D>();
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  for (const root of component.objects) {
    root.traverseVisible((object) => {
      if (
        object instanceof THREE.Mesh ||
        object instanceof THREE.Line ||
        object instanceof THREE.Sprite
      ) {
        if (object.material.visible) {
          meshes.add(object);
          materials.add(object.material);
          geometries.add(object.geometry);
        }
      }
    });
  }

  const still: number[] = [];
  const orbit: number[] = [];
  const gpu: number[] = [];
  for (let index = 0; index < samples; index++) {
    const shownFirst = index % 2 === 0;
    still.push(await added(shownFirst, (shown) => probe.sample(shown, false)));
    orbit.push(await added(shownFirst, (shown) => probe.sample(shown, true)));
  }
  backend.trackTimestamp = timestamps;
  const gpuSamples = timestamps ? samples : 0;
  for (let index = 0; index < gpuSamples; index++) {
    gpu.push(await added(index % 2 === 0, (shown) => probe.sampleGpu(shown)));
  }

  return {
    task,
    draws: withComponent.draws - without.draws,
    triangles: withComponent.triangles - without.triangles,
    meshes: meshes.size,
    materials: materials.size,
    geometries: geometries.size,
    "still (µs)": rounded(median(still)),
    "orbit (µs)": rounded(median(orbit)),
    "gpu (µs)": timestamps ? rounded(median(gpu)) : null
  };
}

async function added(
  shownFirst: boolean,
  sample: (shown: boolean) => Promise<number>
): Promise<number> {
  const first = await sample(shownFirst);
  const second = await sample(!shownFirst);

  return shownFirst ? first - second : second - first;
}

function rounded(
  value: number
): number {
  return Math.round(value * 10) / 10;
}

function median(
  values: number[]
): number {
  const sorted = values.toSorted((a, b) => a - b);

  return sorted[Math.floor(sorted.length / 2)];
}

declare global {
  interface Window {
    componentNames: string[];
    measureComponent: typeof measure;
  }
}

window.componentNames = Object.keys(COMPONENTS);
window.measureComponent = measure;
