// Import Internal Dependencies
import { UVRegionLayer } from "#src/rendering/overlays/UVRegions.ts";
import {
  makeSvg,
  makeViewport,
  readAttributes
} from "../overlay.ts";
import { makeUvMap } from "./map.ts";

type Box = [x: number, y: number, width: number, height: number];

function measureBox(
  path: SVGPathElement
): Box {
  const points = [...(path.getAttribute("d") ?? "").matchAll(/([-\d.]+),([-\d.]+)/g)];
  const xs = points.map(([, x]) => Number(x));
  const ys = points.map(([, , y]) => Number(y));
  const x = Math.min(...xs);
  const y = Math.min(...ys);

  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
}

export function readBorders(
  svg: Element
) {
  return [...svg.querySelectorAll<SVGGElement>("g[data-overlay='uv'] > g")].map((group) => {
    const [casing, border] = group.querySelectorAll("path");

    return {
      box: measureBox(border),
      path: border.getAttribute("d"),
      color: border.getAttribute("stroke"),
      dashed: border.hasAttribute("stroke-dasharray"),
      width: border.style.strokeWidth,
      fill: border.style.fill,
      fillOpacity: border.style.fillOpacity,
      opacity: group.style.opacity,
      marker: group.querySelector("polygon")?.getAttribute("points") ?? null,
      casing: casing.style.display === "none" ? null : {
        box: measureBox(casing),
        color: casing.getAttribute("stroke"),
        width: casing.style.strokeWidth
      }
    };
  });
}

export function createUvLayer(
  zoom = 4
) {
  const svg = makeSvg();
  const map = makeUvMap({ x: 64, y: 64 });
  const viewport = makeViewport(zoom);
  const layer = new UVRegionLayer(svg, viewport, map);

  return {
    svg,
    map,
    viewport,
    layer,
    borders: () => readBorders(svg),
    labels: () => [...svg.querySelectorAll("text:not([data-overlay])")].map((text) => text.textContent),
    sizes: () => [...svg.querySelectorAll("[data-overlay='uv-size'][visibility='visible']")]
      .map((text) => [text.textContent, ...readAttributes(text, "x", "y")])
  };
}
