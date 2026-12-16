export function closestElement(
  node: Node,
  selector: string
): HTMLElement | null {
  const element = node instanceof Element ? node : node.parentElement;

  return element?.closest<HTMLElement>(selector) ?? null;
}
