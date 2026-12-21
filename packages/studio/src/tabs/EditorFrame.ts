// Import Third-party Dependencies
import {
  parseProfileCaptureReply,
  parseSnapshotReply,
  type LaunchMessage,
  type PortReply,
  type ProfileCaptureRequest,
  type ShellMessage,
  type SnapshotRequest
} from "@jolly-pixel/editor.host";

export interface FrameTarget {
  readonly window: Window | null;
  readonly contentVisible: boolean;
  show(visible: boolean): void;
  retitle(title: string): void;
  remove(): void;
}

export interface EditorFrameOptions {
  id: string;
  target: FrameTarget;
  title: string;
  reads: ReadonlySet<string>;
  origin: string;
}

type LaunchHints = Pick<
  LaunchMessage,
  "reveal" | "tag" | "joinPeer" | "followPeer"
>;
type FrameLaunch = Omit<LaunchMessage, keyof LaunchHints | "visible">;

export class EditorFrame {
  readonly id: string;
  readonly reads: ReadonlySet<string>;
  readonly target: FrameTarget;

  #title: string;
  #origin: string;
  #stops: Array<() => void> | null = null;
  #unsent: LaunchHints = {};

  constructor(
    options: EditorFrameOptions
  ) {
    this.id = options.id;
    this.reads = options.reads;
    this.target = options.target;
    this.#title = options.title;
    this.#origin = options.origin;
    this.target.retitle(this.#title);
  }

  get title(): string {
    return this.#title;
  }

  get showing(): boolean {
    return this.#stops !== null && this.target.contentVisible;
  }

  accepts(
    event: MessageEvent
  ): boolean {
    return event.source !== null &&
      event.source === this.target.window &&
      event.origin === this.#origin;
  }

  show(
    visible: boolean
  ): void {
    const before = this.target.contentVisible;
    this.target.show(visible);
    if (this.#stops !== null && this.target.contentVisible !== before) {
      this.post({
        type: "jolly-visibility",
        visible: this.target.contentVisible
      });
    }
  }

  retitle(
    title: string
  ): void {
    this.#title = title;
    this.target.retitle(title);
  }

  launch(
    message: FrameLaunch,
    stops: Array<() => void>
  ): void {
    this.#stops = stops;
    const hints = this.#unsent;
    this.#unsent = {};
    this.#send(
      {
        ...message,
        ...hints,
        visible: this.target.contentVisible
      },
      Object.values(message.ports).filter((port) => port !== undefined)
    );
  }

  reveal(
    key: string
  ): void {
    this.#direct({ reveal: key }, {
      type: "jolly-reveal",
      key
    });
  }

  view(
    tag: string
  ): void {
    this.#direct({ tag }, {
      type: "jolly-view",
      tag
    });
  }

  joinPeer(
    personId: string
  ): void {
    this.#direct({ joinPeer: personId }, {
      type: "jolly-join-peer",
      personId
    });
  }

  followPeer(
    personId: string | null
  ): void {
    this.#direct({ followPeer: personId ?? undefined }, {
      type: "jolly-follow-peer",
      personId
    });
  }

  post(
    message: ShellMessage
  ): void {
    this.#send(message, []);
  }

  captureProfile(
    request: ProfileCaptureRequest
  ): Promise<unknown> {
    return this.#ask({
      type: "jolly-profile-capture",
      ...request
    }, "capture", parseProfileCaptureReply);
  }

  snapshot(
    request: SnapshotRequest
  ): Promise<Uint8Array<ArrayBuffer>> {
    return this.#ask({
      type: "jolly-snapshot",
      ...request
    }, "snapshot", parseSnapshotReply);
  }

  closePorts(): void {
    for (const stop of this.#stops ?? []) {
      stop();
    }
    this.#stops = null;
  }

  dispose(): void {
    this.closePorts();
    this.target.remove();
  }

  #ask<T>(
    message: ShellMessage,
    what: string,
    parse: (data: unknown) => PortReply<T> | undefined
  ): Promise<T> {
    const stops = this.#stops;
    if (stops === null) {
      return Promise.reject(new Error("This editor is still loading: retry once it shows."));
    }

    const { port1, port2 } = new MessageChannel();
    const { promise, resolve, reject } = Promise.withResolvers<T>();
    function stop(): void {
      port1.close();
      reject(new Error(`The editor closed before its ${what} ended.`));
    }
    stops.push(stop);
    port1.addEventListener("message", (event) => {
      const index = stops.indexOf(stop);
      if (index !== -1) {
        stops.splice(index, 1);
      }
      port1.close();
      const reply = parse(event.data);
      if (reply === undefined) {
        reject(new Error(`The editor answered no ${what}.`));
      }
      else if (reply.error === null) {
        resolve(reply.result);
      }
      else {
        reject(new Error(reply.error));
      }
    }, { once: true });
    port1.start();
    this.#send(message, [port2]);

    return promise;
  }

  #direct(
    hint: LaunchHints,
    message: ShellMessage
  ): void {
    if (this.#stops === null) {
      this.#unsent = {
        ...this.#unsent,
        ...hint
      };
    }
    else {
      this.post(message);
    }
  }

  #send(
    message: ShellMessage | LaunchMessage,
    transfer: Transferable[]
  ): void {
    this.target.window?.postMessage(message, this.#origin, transfer);
  }
}
