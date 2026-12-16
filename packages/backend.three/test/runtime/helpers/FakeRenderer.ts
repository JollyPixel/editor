export class FakeAnimationRenderer {
  readonly backend = {};
  readonly info = {
    render: {
      drawCalls: 0,
      triangles: 0
    },
    memory: {
      geometries: 0,
      textures: 0,
      programs: 0,
      attributesSize: 0,
      indexAttributesSize: 0,
      texturesSize: 0
    }
  };

  readonly pixelRatios: number[] = [];
  readonly setPixelRatio = (ratio: number): void => {
    this.pixelRatios.push(ratio);
  };

  #loop: ((time: number) => void) | null = null;

  get looping(): boolean {
    return this.#loop !== null;
  }

  setAnimationLoop(
    callback: ((time: number) => void) | null
  ): void {
    this.#loop = callback;
  }

  tick(
    time: number
  ): void {
    this.#loop?.(time);
  }
}

type Listener = (...args: any[]) => void;

export class FakeRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly source = new FakeAnimationRenderer();
  readonly renderComponents = [];
  draws = 0;

  #listeners = new Map<string, Set<Listener>>();

  constructor(
    canvas: HTMLCanvasElement
  ) {
    this.canvas = canvas;
  }

  adaptPixelRatio(
    ratio: number
  ): void {
    this.source.setPixelRatio(ratio);
  }

  on(
    type: string,
    listener: Listener
  ): this {
    const listeners = this.#listeners.get(type) ?? new Set();
    listeners.add(listener);
    this.#listeners.set(type, listeners);

    return this;
  }

  off(
    type: string,
    listener: Listener
  ): void {
    this.#listeners.get(type)?.delete(listener);
  }

  emit(
    type: string,
    ...payload: unknown[]
  ): void {
    for (const listener of this.#listeners.get(type) ?? []) {
      listener(...payload);
    }
  }

  observeResize(): void {
    return;
  }

  unobserveResize(): void {
    return;
  }

  draw(): void {
    this.draws++;
    this.emit("draw");
    this.emit("presented");
  }

  clear(): void {
    return;
  }

  dispose(): void {
    return;
  }
}
