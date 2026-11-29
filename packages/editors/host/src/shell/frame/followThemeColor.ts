// Import Internal Dependencies
import { PageAppearance } from "../../preferences/appearance/PageAppearance.ts";

// CONSTANTS
const kDarkScheme = "(prefers-color-scheme: dark)";

export function followThemeColor(
  element: HTMLElement
): () => void {
  const unfollow = new AbortController();
  const meta = themeColorMeta();
  function paint(): void {
    meta.content = getComputedStyle(element).backgroundColor;
  }

  new PageAppearance().watch(paint, unfollow.signal);
  window.matchMedia(kDarkScheme).addEventListener("change", paint, {
    signal: unfollow.signal
  });
  paint();

  return () => unfollow.abort();
}

function themeColorMeta(): HTMLMetaElement {
  const existing = document.querySelector<HTMLMetaElement>("meta[name='theme-color']");
  if (existing !== null) {
    return existing;
  }

  const meta = document.createElement("meta");
  meta.name = "theme-color";
  document.head.append(meta);

  return meta;
}
