// Import Node.js Dependencies
import type { TestContext } from "node:test";

// Import Internal Dependencies
import { stubProperty } from "./stub.ts";

class FakeWebSocket extends EventTarget {
  readonly url: string;
  readonly protocols: string[];
  readyState = 0;
  binaryType: BinaryType = "blob";

  constructor(
    url: string,
    protocols: string[]
  ) {
    super();
    this.url = url;
    this.protocols = protocols;
  }

  send(): void {
    throw new Error("The socket never opened.");
  }

  close(
    code = 1000
  ): void {
    this.readyState = 3;
    this.dispatchEvent(Object.assign(new Event("close"), {
      code,
      reason: ""
    }));
  }
}

export function recordWebSockets(
  context: TestContext
): FakeWebSocket[] {
  const sockets: FakeWebSocket[] = [];
  context.after(stubProperty(globalThis, "WebSocket", class extends FakeWebSocket {
    constructor(
      url: string,
      protocols: string[]
    ) {
      super(url, protocols);
      sockets.push(this);
    }
  }));

  return sockets;
}
