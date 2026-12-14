// CONSTANTS
const kButtonInputTypes = new Set([
  "button",
  "checkbox",
  "color",
  "radio",
  "reset",
  "submit"
]);
const kButtonRoles = new Set([
  "button",
  "checkbox",
  "radio",
  "switch",
  "tab"
]);

export function reclaimCanvasFocus(
  canvas: HTMLCanvasElement,
  signal: AbortSignal
): void {
  canvas.addEventListener(
    "pointerenter",
    () => {
      let active = canvas.ownerDocument.activeElement;
      while (active?.shadowRoot?.activeElement) {
        active = active.shadowRoot.activeElement;
      }
      if (active === null || active === canvas) {
        return;
      }

      const role = active.getAttribute("role");
      const isButton = role === null ?
        active.localName === "button" ||
        (
          active.localName === "input" &&
          kButtonInputTypes.has(active.getAttribute("type")?.toLowerCase() ?? "text")
        ) :
        kButtonRoles.has(role);
      if (!isButton) {
        return;
      }

      let node: Element | null = active;
      while (node !== null) {
        if (
          node.localName === "dialog" ||
          node.hasAttribute("popover") ||
          node.getAttribute("aria-expanded") === "true"
        ) {
          return;
        }

        const root = node.getRootNode();
        node = node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
      }

      canvas.focus({ preventScroll: true });
    },
    { signal }
  );
}
