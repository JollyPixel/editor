// CONSTANTS
const kEllipsis = "…";
const kGraphemes = new Intl.Segmenter(undefined, {
  granularity: "grapheme"
});

export function fitText(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (context.measureText(text).width <= maxWidth) {
    return text;
  }

  const graphemes = Array.from(
    kGraphemes.segment(text),
    ({ segment }) => segment
  );
  let fitting = 0;
  let overflowing = graphemes.length;
  while (overflowing - fitting > 1) {
    const middle = Math.floor((fitting + overflowing) / 2);
    const candidate = graphemes.slice(0, middle).join("") + kEllipsis;
    if (context.measureText(candidate).width <= maxWidth) {
      fitting = middle;
    }
    else {
      overflowing = middle;
    }
  }

  return graphemes.slice(0, fitting).join("").trimEnd() + kEllipsis;
}
