// Import Third-party Dependencies
import type { EasingJSON } from "@jolly-pixel/math";

// Import Internal Dependencies
import "../../../../src/controls/easing/EasingEditor.ts";
import type { GalleryExample } from "../../types.ts";
import { readDetail } from "../../../../src/core/dom.ts";
import type { JollyChangeDetail } from "../../../../src/field/events.ts";

interface PanelOptions {
  name: string;
  value: EasingJSON;
  readonly?: boolean;
}

// CONSTANTS
const kPanels: PanelOptions[] = [
  {
    name: "cubic bezier",
    value: {
      type: "cubicBezier",
      x1: 0.45,
      y1: 0,
      x2: 0.55,
      y2: 1
    }
  },
  {
    name: "out elastic",
    value: {
      type: "elastic",
      direction: "out",
      amplitude: 1,
      period: 0.3
    }
  },
  {
    name: "in-out back",
    value: {
      type: "back",
      direction: "inOut",
      overshoot: 1.70158
    }
  },
  {
    name: "steps",
    value: {
      type: "steps",
      count: 5,
      fromStart: false
    }
  },
  {
    name: "readonly",
    value: {
      type: "cubicBezier",
      x1: 0.25,
      y1: 0.1,
      x2: 0.25,
      y2: 1
    },
    readonly: true
  }
];

export const EASING_EDITOR_EXAMPLE: GalleryExample = {
  render(host) {
    const root = document.createElement("div");
    root.className = "scenario-grid";

    const hint = document.createElement("p");
    hint.className = "scenario-hint";
    hint.textContent =
      "Drag a bezier handle or change a parameter. Each panel writes its own value back, " +
      "so the readout is the committed easing.";
    root.append(hint);

    for (const options of kPanels) {
      root.append(
        buildPanel(options)
      );
    }

    host.append(root);
  }
};

function buildPanel(
  options: PanelOptions
): HTMLElement {
  const cell = document.createElement("div");
  cell.className = "state-row";
  cell.dataset.panel = options.name;

  const caption = document.createElement("code");
  caption.className = "state-name";
  caption.textContent = options.name;

  const editor = document.createElement("jolly-easing-editor");
  editor.value = options.value;
  editor.readonly = options.readonly ?? false;

  const readout = document.createElement("code");
  readout.className = "state-name";
  readout.dataset.readout = options.name;
  readout.textContent = JSON.stringify(options.value);

  function writeBack(
    event: Event
  ): void {
    const detail = readDetail<JollyChangeDetail<EasingJSON>>(event);
    if (detail === null) {
      return;
    }

    editor.value = detail.value;
    readout.textContent = JSON.stringify(detail.value);
  }

  editor.addEventListener("jolly-input", writeBack);
  editor.addEventListener("jolly-change", writeBack);

  cell.append(
    caption,
    editor,
    readout
  );

  return cell;
}
