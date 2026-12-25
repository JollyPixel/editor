// Import Node.js Dependencies
import { setImmediate } from "node:timers";

class FakeDataChannel extends EventTarget {
  readyState: RTCDataChannelState = "connecting";
  readonly bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  binaryType: BinaryType = "arraybuffer";
  remote: FakeDataChannel | null = null;

  open(
    remote: FakeDataChannel
  ): void {
    this.remote = remote;
    this.readyState = "open";
    this.dispatchEvent(new Event("open"));
  }

  send(
    data: Uint8Array
  ): void {
    const { remote } = this;
    queueMicrotask(() => remote?.dispatchEvent(new MessageEvent("message", {
      data
    })));
  }

  close(): void {
    if (this.readyState !== "closed") {
      this.readyState = "closed";
      this.dispatchEvent(new Event("close"));
      queueMicrotask(() => this.remote?.close());
    }
  }
}

export class FakePeerConnection extends EventTarget {
  static readonly #connections = new Map<string, FakePeerConnection>();

  static get all(): FakePeerConnection[] {
    return [...this.#connections.values()];
  }

  localDescription: RTCSessionDescriptionInit | null = null;
  connectionState: RTCPeerConnectionState = "new";
  readonly #id = crypto.randomUUID();
  readonly #channel = new FakeDataChannel();
  #remote: FakePeerConnection | null = null;
  #reached = false;

  createDataChannel(): FakeDataChannel {
    return this.#channel;
  }

  readonly setLocalDescription = async(): Promise<void> => {
    FakePeerConnection.#connections.set(this.#id, this);
    this.localDescription = {
      type: this.#remote === null ? "offer" : "answer",
      sdp: this.#id
    };
    for (const candidate of [this.#id, ""]) {
      setImmediate(() => this.dispatchEvent(Object.assign(new Event("icecandidate"), {
        candidate: {
          candidate,
          sdpMid: "0",
          sdpMLineIndex: 0,
          usernameFragment: null
        }
      })));
    }
  };

  readonly setRemoteDescription = async(
    { sdp = "" }: RTCSessionDescriptionInit
  ): Promise<void> => {
    const remote = FakePeerConnection.#connections.get(sdp);
    if (remote === undefined) {
      throw new Error("Invalid session description.");
    }
    this.#remote = remote;
  };

  async addIceCandidate(
    { candidate }: RTCIceCandidateInit
  ): Promise<void> {
    if (this.#remote === null || candidate === "") {
      throw new Error("Unexpected candidate.");
    }
    this.#reached = true;
    if (this.#remote.#reached) {
      this.#channel.open(this.#remote.#channel);
      this.#remote.#channel.open(this.#channel);
    }
  }

  fail(): void {
    this.connectionState = "failed";
    this.dispatchEvent(new Event("connectionstatechange"));
  }

  close(): void {
    this.connectionState = "closed";
    this.#channel.close();
    FakePeerConnection.#connections.delete(this.#id);
  }
}
