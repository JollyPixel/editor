// Import Internal Dependencies
import {
  PopoverController,
  type PopoverControllerOptions
} from "../../../src/field/PopoverController.ts";
import { recordingHost } from "../reactive/host.ts";

export type PopoverFixture = ReturnType<typeof popoverFixture>;

export function popoverFixture(
  options: Partial<PopoverControllerOptions> = {}
) {
  const anchor = document.createElement("button");
  const popover = document.createElement("div");
  popover.setAttribute("popover", "auto");
  Object.defineProperties(popover, {
    showPopover: {
      value: () => undefined,
      configurable: true
    },
    hidePopover: {
      value: () => undefined,
      configurable: true
    }
  });
  document.body.append(anchor, popover);
  const host = recordingHost();
  const controller = new PopoverController(host, {
    anchor: () => anchor,
    popover: () => popover,
    ...options
  });

  return {
    anchor,
    popover,
    host,
    controller,
    enter() {
      controller.onPointerEnter(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    },
    leave() {
      controller.onPointerLeave(new PointerEvent("pointerleave", { pointerType: "mouse" }));
    },
    cleanup() {
      controller.hostDisconnected();
      anchor.remove();
      popover.remove();
    }
  };
}
