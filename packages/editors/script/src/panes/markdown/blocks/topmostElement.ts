export function topmostElement(
  article: HTMLElement,
  node: Node
): HTMLElement | null {
  let current: Node | null = node;
  while (current !== null && current.parentNode !== article) {
    current = current.parentNode;
  }

  return current instanceof HTMLElement ? current : null;
}
