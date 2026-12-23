// Import Internal Dependencies
import {
  Input,
  type InputOptions
} from "../../src/index.ts";
import * as mocks from "../mocks/index.ts";
import { MouseCanvasAdapter } from "../devices/mouse/Mouse.fixture.ts";
import { createKeyEvent } from "./dom.ts";

export function createInputFixture(
  options: InputOptions = {}
) {
  const canvas = new MouseCanvasAdapter();
  const documentAdapter = new mocks.DocumentAdapter();
  const windowAdapter = new mocks.WindowAdapter();
  const input = new Input(canvas, {
    documentAdapter,
    windowAdapter,
    ...options
  });
  input.connect();

  return {
    input,
    canvas,
    windowAdapter,
    keys(changes: string) {
      for (const [, sign, code] of changes.matchAll(/([+-])(\w+)/g)) {
        const event = createKeyEvent(sign === "+" ? "keydown" : "keyup", { code });
        documentAdapter.dispatch(event.type, event);
      }
    },
    plug(index = 0) {
      const pad = mocks.Gamepad();
      windowAdapter.navigator.gamepads[index] = pad;

      return pad;
    }
  };
}
