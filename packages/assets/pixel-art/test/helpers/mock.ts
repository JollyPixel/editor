// Import Node.js Dependencies
import { mock } from "node:test";

export interface RecordedCalls<TArgs extends unknown[]> {
  mock: {
    calls: readonly { arguments: TArgs; }[];
  };
}

export function readCalls<TArgs extends unknown[]>(
  fn: RecordedCalls<TArgs>
): TArgs[] {
  return fn.mock.calls.map((call) => call.arguments);
}

export function nextFrame(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  requestAnimationFrame(() => resolve());

  return promise;
}

export function mockGhostLayer<TState>() {
  return {
    set: mock.fn<(clientId: string, state: TState) => void>(),
    remove: mock.fn<(clientId: string) => void>(),
    clearAll: mock.fn<() => void>()
  };
}
