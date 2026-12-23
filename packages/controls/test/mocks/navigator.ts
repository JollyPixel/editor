// Import Node.js Dependencies
import { mock } from "node:test";

export interface GamepadMock {
  buttons: Array<{ pressed: boolean; value: number; } | null>;
  axes: Array<number | null>;
  vibrationActuator: ReturnType<typeof GamepadHapticActuator> | null;
}

export function GamepadHapticActuator() {
  return {
    playEffect: mock.fn<globalThis.GamepadHapticActuator["playEffect"]>(
      () => Promise.resolve("complete")
    ),
    reset: mock.fn<globalThis.GamepadHapticActuator["reset"]>(
      () => Promise.resolve("complete")
    )
  } satisfies globalThis.GamepadHapticActuator;
}

export function Gamepad(): GamepadMock {
  return {
    buttons: Array.from({ length: 17 }, () => {
      return { pressed: false, value: 0 };
    }),
    axes: [0, 0, 0, 0],
    vibrationActuator: null
  };
}

export class NavigatorAdapter {
  gamepads: Array<GamepadMock | null> = [null, null, null, null];

  pollGamepads(): (globalThis.Gamepad | null)[] {
    return this.gamepads as unknown as (globalThis.Gamepad | null)[];
  }

  vibrate(_pattern: VibratePattern) {
    return true;
  }
}
