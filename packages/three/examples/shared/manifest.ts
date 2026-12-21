// CONSTANTS
export const EXAMPLE_GROUPS: Record<string, Record<string, string>> = {
  Components: {
    Grid: "/grid/",
    "Area Box": "/area-box/",
    "Marquee Box": "/marquee-box/",
    "Transform Controls": "/transform-controls/",
    "Studio Sky": "/sky/",
    "Scene Gizmos": "/scene-gizmos/"
  },
  Frustum: {
    Local: "/frustum/local/",
    "Peer Sync": "/frustum/sync/"
  },
  "Mesh Highlight": {
    Basic: "/mesh-highlight/basic/",
    "Peer Sync": "/mesh-highlight/peer-sync/",
    Stress: "/mesh-highlight/stress/"
  }
};

export function exampleOptions(): Record<string, string> {
  const options: Record<string, string> = { Home: "/" };
  for (const [group, examples] of Object.entries(EXAMPLE_GROUPS)) {
    for (const [label, path] of Object.entries(examples)) {
      options[`${group}: ${label}`] = path;
    }
  }

  return options;
}
