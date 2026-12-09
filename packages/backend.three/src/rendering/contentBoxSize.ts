export interface ContentBoxSize {
  readonly width: number;
  readonly height: number;
}

export function contentBoxSize(
  element: Element
): ContentBoxSize {
  const { width, height } = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  const horizontal = edges(
    style.paddingLeft,
    style.paddingRight,
    style.borderLeftWidth,
    style.borderRightWidth
  );
  const vertical = edges(
    style.paddingTop,
    style.paddingBottom,
    style.borderTopWidth,
    style.borderBottomWidth
  );

  return {
    width: Math.max(0, width - horizontal),
    height: Math.max(0, height - vertical)
  };
}

function edges(
  ...values: string[]
): number {
  let total = 0;
  for (const value of values) {
    const parsed = Number.parseFloat(value);
    total += Number.isFinite(parsed) ? parsed : 0;
  }

  return total;
}
