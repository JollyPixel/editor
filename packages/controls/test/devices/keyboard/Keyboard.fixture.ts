// Import Internal Dependencies
import {
  Keyboard,
  type KeyboardOptions
} from "../../../src/index.ts";
import { DocumentAdapter } from "../../mocks/index.ts";
import {
  createKeyEvent,
  type KeyEventData
} from "../../helpers/dom.ts";

export function createConnectedKeyboardFixture(
  options: KeyboardOptions = {}
) {
  const documentAdapter = new DocumentAdapter();
  const keyboard = new Keyboard({ documentAdapter, ...options });
  keyboard.connect();

  function dispatch(
    ...args: Parameters<typeof createKeyEvent>
  ) {
    const event = createKeyEvent(...args);
    documentAdapter.dispatch(event.type, event);

    return event;
  }

  return {
    keyboard,
    dispatch,
    press: (eventData: KeyEventData) => dispatch("keydown", eventData).defaultPrevented,
    release: (code: string) => dispatch("keyup", { code })
  };
}
