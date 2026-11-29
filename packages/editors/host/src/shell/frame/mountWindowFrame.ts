// Import Internal Dependencies
import { followThemeColor } from "./followThemeColor.ts";
import "./TitleBar.ts";

// CONSTANTS
const kWindowFrameStyle = `
  html {
    box-sizing: border-box;
    padding-block-start: env(titlebar-area-height, 0px);
  }

  jolly-title-bar[window-frame] {
    position: fixed;
    inset: 0 0 auto;
    background: var(--jolly-surface);
  }
`;

export function mountWindowFrame(): () => void {
  const style = document.createElement("style");
  style.textContent = kWindowFrameStyle;
  document.head.append(style);

  const titleBar = document.createElement("jolly-title-bar");
  titleBar.toggleAttribute("window-frame", true);
  titleBar.textContent = document.title;
  (document.querySelector("jolly-scope") ?? document.body).prepend(titleBar);
  const unfollow = followThemeColor(titleBar);

  return () => {
    unfollow();
    titleBar.remove();
    style.remove();
  };
}
