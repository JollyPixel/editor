export interface RimPoint {
  x: number;
  y: number;
}

export function shapeRim(
  sides: number
): RimPoint[] {
  const corners = Array.from({ length: sides }, (_, index) => {
    const angle = (Math.PI / 2) - (Math.PI / sides) + (2 * Math.PI * index / sides);

    return {
      x: Math.cos(angle),
      y: Math.sin(angle)
    };
  });
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  return corners.map((corner) => {
    return {
      x: (corner.x - centerX) / (maxX - minX),
      y: (corner.y - centerY) / (maxY - minY)
    };
  });
}
