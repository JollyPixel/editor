export interface TimedPass {
  frame: number;
  index: number;
  target: string;
  draws: number;
  ms: number;
}

export interface FrameRecording {
  intervals: number[];
  /**
   * Main-thread milliseconds spent in animation frame callbacks, per frame.
   */
  cpu: number[];
  passes: TimedPass[];
  frames: number;
  timestamps: boolean;
}

export interface GpuPassTimer {
  start(): void;
  stop(): Promise<FrameRecording>;
}

type Method = (this: any, ...params: any[]) => any;

export function installGpuPassTimer(
  key: string
): void {
  const scope = globalThis as unknown as Record<
    string,
    { prototype: Record<string, Method>; } | undefined
  >;
  if (scope.GPUAdapter === undefined) {
    return;
  }

  const maxPasses = 64;
  const state = {
    measuring: false,
    frame: 0,
    passIndex: 0,
    lastFrameAt: 0,
    device: null as any,
    timestamps: false,
    intervals: [] as number[],
    cpu: [] as number[],
    frameCpu: 0,
    passes: [] as TimedPass[],
    pending: new Set<Promise<void>>()
  };

  function wrap(
    owner: string,
    method: string,
    around: (original: Method) => Method
  ): void {
    const prototype = scope[owner]?.prototype;
    const original = prototype?.[method];
    if (prototype !== undefined && typeof original === "function") {
      prototype[method] = around(original);
    }
  }

  wrap("GPUAdapter", "requestDevice", (original) => async function requestDevice(descriptor: any = {}) {
    const features = new Set<string>(descriptor.requiredFeatures ?? []);
    if (this.features.has("timestamp-query")) {
      features.add("timestamp-query");
    }
    const device = await original.call(this, {
      ...descriptor,
      requiredFeatures: [...features]
    });
    state.device = device;
    state.timestamps = device.features.has("timestamp-query");

    return device;
  });
  wrap("GPUTexture", "createView", (original) => function createView(...params) {
    const view = original.apply(this, params);
    view.__benchTarget = `${this.width}x${this.height} ${this.format}` +
      (this.sampleCount > 1 ? ` x${this.sampleCount}` : "");

    return view;
  });
  wrap("GPUCommandEncoder", "beginRenderPass", (original) => function beginRenderPass(descriptor: any) {
    const colors = (descriptor.colorAttachments ?? [])
      .filter(Boolean)
      .map((attachment: any) => attachment.view?.__benchTarget ?? "canvas");
    const depth = descriptor.depthStencilAttachment?.view?.__benchTarget;
    const pass: TimedPass = {
      frame: state.frame,
      index: state.passIndex++,
      target: depth ? `${colors.join(" + ")} | depth ${depth}` : colors.join(" + "),
      draws: 0,
      ms: 0
    };
    let timed = descriptor;
    if (state.measuring && state.timestamps && !descriptor.timestampWrites) {
      this.__benchQueries ??= state.device.createQuerySet({
        type: "timestamp",
        count: maxPasses * 2
      });
      this.__benchPasses ??= [];
      const slot = this.__benchPasses.length;
      if (slot < maxPasses) {
        this.__benchPasses.push(pass);
        timed = {
          ...descriptor,
          timestampWrites: {
            querySet: this.__benchQueries,
            beginningOfPassWriteIndex: slot * 2,
            endOfPassWriteIndex: (slot * 2) + 1
          }
        };
      }
    }
    const encoder = original.call(this, timed);
    encoder.__benchPass = pass;

    return encoder;
  });
  for (const method of ["draw", "drawIndexed", "drawIndirect", "drawIndexedIndirect"]) {
    wrap("GPURenderPassEncoder", method, (original) => function draw(...params) {
      if (this.__benchPass) {
        this.__benchPass.draws++;
      }

      return original.apply(this, params);
    });
  }
  wrap("GPUCommandEncoder", "finish", (original) => function finish(...params) {
    const passes: TimedPass[] | undefined = this.__benchPasses;
    if (!passes || passes.length === 0) {
      return original.apply(this, params);
    }

    const bytes = passes.length * 16;
    const resolve = state.device.createBuffer({
      size: bytes,
      usage: 0x0200 | 0x0004
    });
    const read = state.device.createBuffer({
      size: bytes,
      usage: 0x0008 | 0x0001
    });
    this.resolveQuerySet(this.__benchQueries, 0, passes.length * 2, resolve, 0);
    this.copyBufferToBuffer(resolve, 0, read, 0, bytes);
    const commands = original.apply(this, params);
    commands.__benchRead = {
      read,
      resolve,
      queries: this.__benchQueries,
      passes
    };

    return commands;
  });
  wrap("GPUQueue", "submit", (original) => function submit(buffers: any[]) {
    const result = original.call(this, buffers);
    for (const commands of buffers) {
      const pending = commands.__benchRead;
      if (!pending) {
        continue;
      }

      const done = pending.read.mapAsync(1).then(() => {
        const ticks = new BigInt64Array(pending.read.getMappedRange());
        pending.passes.forEach((pass: TimedPass, slot: number) => {
          pass.ms = Number(ticks[(slot * 2) + 1] - ticks[slot * 2]) / 1e6;
          state.passes.push(pass);
        });
        pending.read.unmap();
        pending.read.destroy();
        pending.resolve.destroy();
        pending.queries.destroy();
      });
      state.pending.add(done);
      void done.finally(() => state.pending.delete(done));
    }

    return result;
  });

  const requestFrame = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => requestFrame((time) => {
    if (time !== state.lastFrameAt) {
      if (state.measuring && state.lastFrameAt > 0) {
        state.intervals.push(time - state.lastFrameAt);
        state.cpu.push(state.frameCpu);
      }
      state.lastFrameAt = time;
      state.frameCpu = 0;
      state.frame++;
      state.passIndex = 0;
    }
    const start = performance.now();
    callback(time);
    state.frameCpu += performance.now() - start;
  });

  const timer: GpuPassTimer = {
    start() {
      state.intervals = [];
      state.cpu = [];
      state.passes = [];
      state.lastFrameAt = 0;
      state.measuring = true;
    },
    async stop() {
      state.measuring = false;
      const frames = state.intervals.length;
      await Promise.all(state.pending);

      return {
        intervals: state.intervals,
        cpu: state.cpu,
        passes: state.passes,
        frames,
        timestamps: state.timestamps
      };
    }
  };
  Object.defineProperty(window, key, { value: timer });
}
