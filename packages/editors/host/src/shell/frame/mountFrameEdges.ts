// CONSTANTS
const kFrameEdgeStyle = `
  :root {
    --jolly-edge-top: 0px;
    --jolly-edge-start: 0px;
    --jolly-edge-end: 0px;
  }
`;

export function mountFrameEdges(): () => void {
  const style = document.createElement("style");
  style.textContent = kFrameEdgeStyle;
  document.head.append(style);

  return () => style.remove();
}
