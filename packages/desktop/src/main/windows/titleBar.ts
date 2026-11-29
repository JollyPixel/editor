// Import Node.js Dependencies
import process from "node:process";

// Import Third-party Dependencies
import type {
  BrowserWindow,
  BrowserWindowConstructorOptions,
  TitleBarOverlay
} from "electron";

// CONSTANTS
const kHeight = 40;
const kDefaultColor = "#0e1316";
const kHexColor = /^#[0-9a-f]{6}$/i;
const kLightSymbol = "#e6eaed";
const kDarkSymbol = "#1d2328";
const kLightBackground = 0.6;

export function titleBarOptions(): BrowserWindowConstructorOptions {
  return {
    titleBarStyle: "hidden",
    titleBarOverlay: titleBarOverlay(null),
    trafficLightPosition: {
      x: 14,
      y: 13
    }
  };
}

export function paintTitleBar(
  window: BrowserWindow,
  overlay: TitleBarOverlay
): void {
  if (process.platform !== "darwin" && !window.isDestroyed()) {
    window.setTitleBarOverlay(overlay);
  }
}

export function titleBarOverlay(
  themeColor: string | null
): TitleBarOverlay {
  const color = themeColor !== null && kHexColor.test(themeColor) ?
    themeColor :
    kDefaultColor;

  return {
    color,
    symbolColor: lightness(color) > kLightBackground ? kDarkSymbol : kLightSymbol,
    height: kHeight
  };
}

function lightness(
  hex: string
): number {
  const red = Number.parseInt(hex.slice(1, 3), 16);
  const green = Number.parseInt(hex.slice(3, 5), 16);
  const blue = Number.parseInt(hex.slice(5, 7), 16);

  return ((0.299 * red) + (0.587 * green) + (0.114 * blue)) / 255;
}
