// Import Internal Dependencies
import { EDITOR_WINDOW_NAME_PREFIX } from "#src/shell/windowName.ts";
import { SHELL_ORIGIN } from "./shell.ts";

export type FakeParent = MessagePort & {
  posted: Array<{
    message: unknown;
    origin: string;
  }>;
};

export function fakeParent(): FakeParent {
  const posted: FakeParent["posted"] = [];

  return Object.assign(new MessageChannel().port1, {
    posted,
    postMessage(
      message: unknown,
      origin: string
    ): void {
      posted.push({
        message,
        origin
      });
    }
  });
}

export function frameIn(
  parent: MessageEventSource
): () => void {
  return stubWindow("parent", parent);
}

export function openedBy(
  opener: MessageEventSource,
  name = `${EDITOR_WINDOW_NAME_PREFIX}map`
): () => void {
  const restoreOpener = stubWindow("opener", opener);
  const previousName = window.name;
  window.name = name;

  return () => {
    window.name = previousName;
    restoreOpener();
  };
}

export function postFromParent(
  parent: MessageEventSource,
  data: unknown,
  origin = SHELL_ORIGIN
): void {
  window.dispatchEvent(new MessageEvent("message", {
    source: parent,
    origin,
    data
  }));
}

function stubWindow(
  property: "parent" | "opener",
  value: MessageEventSource
): () => void {
  const descriptor = Object.getOwnPropertyDescriptor(window, property);
  Object.defineProperty(window, property, {
    configurable: true,
    get: () => value
  });

  return () => {
    if (descriptor === undefined) {
      Reflect.deleteProperty(window, property);
    }
    else {
      Object.defineProperty(window, property, descriptor);
    }
  };
}
