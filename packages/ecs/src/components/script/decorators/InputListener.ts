// Import Third-party Dependencies
import type {
  Input,
  InputListenerType
} from "@jolly-pixel/controls";

// Import Internal Dependencies
import {
  declareMember,
  type BehaviorKey,
  type InputListenerDevice
} from "./BehaviorMetadata.ts";

export interface InputEventTarget {
  on(eventName: string, listener: (...args: any[]) => void): unknown;
  off(eventName: string, listener: (...args: any[]) => void): unknown;
}

export interface BehaviorMethodDecorator {
  (target: object, methodName: BehaviorKey, descriptor?: PropertyDescriptor): void;
  (value: (...args: any[]) => unknown, context: ClassMethodDecoratorContext): void;
}

// CONSTANTS
export const INPUT_LISTENER_TARGETS: Readonly<
  Record<InputListenerDevice, (input: Input) => InputEventTarget>
> = {
  input: (input) => input,
  mouse: (input) => input.mouse,
  gamepad: (input) => input.gamepad,
  touchpad: (input) => input.touchpad,
  screen: (input) => input.screen,
  keyboard: (input) => input.keyboard
};

export function InputListener(
  type: InputListenerType
): BehaviorMethodDecorator {
  return function fn(
    target: object,
    key: BehaviorKey | ClassMethodDecoratorContext
  ): void {
    const separator = type.indexOf(".");
    const device = type.slice(0, separator);
    if (!Object.hasOwn(INPUT_LISTENER_TARGETS, device)) {
      throw new Error(`Unknown input listener "${type}".`);
    }

    const { metadata, name } = declareMember(target, key);
    metadata.inputListeners.push({
      device: device as InputListenerDevice,
      event: type.slice(separator + 1),
      methodName: name
    });
  };
}
