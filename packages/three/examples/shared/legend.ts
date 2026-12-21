// Import Third-party Dependencies
import "@jolly-pixel/ui/elements/control";
import "@jolly-pixel/ui/elements/controls";

// CONSTANTS
const kMaxEntriesPerRow = 4;
export const ORBIT_LEGEND: LegendEntry[] = [
  {
    keys: ["Drag"],
    description: "Orbit",
    details: "Drag with the primary mouse button to orbit the camera."
  },
  {
    keys: ["Right drag"],
    description: "Pan",
    details: "Drag with the secondary mouse button to pan the camera target."
  },
  {
    keys: ["Wheel"],
    description: "Zoom",
    details: "Use the mouse wheel to change the camera distance."
  }
];

export interface LegendEntry {
  keys: string[];
  description: string;
  details: string;
}

export function mountLegend(
  scope: HTMLElement,
  entries: LegendEntry[]
): void {
  const legend = document.createElement("jolly-controls");
  legend.heading = "Controls";
  legend.maxEntriesPerRow = Math.min(entries.length, kMaxEntriesPerRow);

  for (const { keys, description, details } of entries) {
    const control = document.createElement("jolly-control");
    control.description = description;
    control.details = details;
    for (const [index, key] of keys.entries()) {
      const kbd = document.createElement("kbd");
      kbd.textContent = key;
      control.append(index === 0 ? "" : " + ", kbd);
    }
    legend.append(control);
  }

  scope.append(legend);
}
