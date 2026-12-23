export interface WheelOptions {
  deltaY?: number;
  deltaMode?: number;
  ctrlKey?: boolean;
  clientX?: number;
  clientY?: number;
}

export function wheel(
  options: WheelOptions = {}
): WheelEvent {
  const event = new WheelEvent("wheel", {
    deltaY: options.deltaY ?? 0,
    deltaMode: options.deltaMode ?? 0,
    clientX: options.clientX ?? 0,
    clientY: options.clientY ?? 0,
    bubbles: true,
    cancelable: true
  });
  Object.defineProperties(event, {
    ctrlKey: { value: options.ctrlKey ?? false },
    clientX: { value: options.clientX ?? 0 },
    clientY: { value: options.clientY ?? 0 }
  });

  return event;
}

export function pressControl(): void {
  window.dispatchEvent(new KeyboardEvent("keydown", {
    key: "Control",
    ctrlKey: true
  }));
}
