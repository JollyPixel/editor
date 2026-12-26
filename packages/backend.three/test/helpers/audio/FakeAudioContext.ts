// Import Third-party Dependencies
import * as THREE from "three/webgpu";

export class FakeAudioParam {
  value: number;
  ramps: { value: number; endTime: number; }[] = [];

  constructor(
    value = 0
  ) {
    this.value = value;
  }

  setValueAtTime(
    value: number
  ): void {
    this.value = value;
  }

  setTargetAtTime(
    value: number
  ): void {
    this.value = value;
  }

  linearRampToValueAtTime(
    value: number,
    endTime: number
  ): void {
    this.value = value;
    this.ramps.push({ value, endTime });
  }

  cancelScheduledValues(): void {
    return undefined;
  }
}

export class FakeAudioNode extends EventTarget {
  readonly context: FakeAudioContext;
  readonly connections = new Set<FakeAudioNode>();

  constructor(
    context: FakeAudioContext
  ) {
    super();
    this.context = context;
  }

  connect(
    node: FakeAudioNode
  ): FakeAudioNode {
    this.connections.add(node);

    return node;
  }

  disconnect(
    node?: FakeAudioNode
  ): void {
    if (node === undefined) {
      this.connections.clear();
    }
    else {
      this.connections.delete(node);
    }
  }
}

export class FakeGainNode extends FakeAudioNode {
  readonly gain = new FakeAudioParam(1);
}

export class FakePannerNode extends FakeAudioNode {
  readonly positionX = new FakeAudioParam();
  readonly positionY = new FakeAudioParam();
  readonly positionZ = new FakeAudioParam();
  readonly orientationX = new FakeAudioParam();
  readonly orientationY = new FakeAudioParam();
  readonly orientationZ = new FakeAudioParam();
}

export class FakeBufferSource extends FakeAudioNode {
  readonly detune = new FakeAudioParam();
  readonly playbackRate = new FakeAudioParam(1);
  loop = false;
  loopStart = 0;
  onended: (() => void) | null = null;
  stoppedAt: number | null = null;

  start(): void {
    this.stoppedAt = null;
  }

  stop(
    when = 0
  ): void {
    this.stoppedAt = when;
  }

  end(): void {
    this.onended?.();
    this.dispatchEvent(new Event("ended"));
  }
}

export class FakeAudioContext {
  currentTime = 0;
  state: AudioContextState = "running";
  readonly destination = new FakeAudioNode(this);
  readonly listener = Object.fromEntries(
    ["position", "forward", "up"].flatMap((name) => ["X", "Y", "Z"].map(
      (axis) => [name + axis, new FakeAudioParam()]
    ))
  );

  createGain(): FakeGainNode {
    return new FakeGainNode(this);
  }

  createPanner(): FakePannerNode {
    return new FakePannerNode(this);
  }

  createBufferSource(): FakeBufferSource {
    return new FakeBufferSource(this);
  }

  async resume(): Promise<void> {
    this.state = "running";
  }
}

export function installFakeAudioContext(): FakeAudioContext {
  const context = new FakeAudioContext();
  THREE.AudioContext.setContext(context as unknown as THREE.AudioContext);

  return context;
}

export function fakeAudioBuffer(): AudioBuffer {
  return { duration: 1 } as AudioBuffer;
}

export function audibleGain(
  node: object
): number {
  if (!(node instanceof FakeAudioNode)) {
    throw new TypeError("Expected a node of the fake audio context.");
  }
  if (node === node.context.destination) {
    return 1;
  }
  const own = node instanceof FakeGainNode ? node.gain.value : 1;

  return own * Math.max(0, ...[...node.connections].map(audibleGain));
}
