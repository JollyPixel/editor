// Import Third-party Dependencies
import { Welcome } from "@jolly-pixel/lantern";

// Import Internal Dependencies
import { basics } from "./basics.ts";
import { MAP_TOURS } from "./mapTours.ts";

export const welcome = new Welcome({
  id: "voxel-map.welcome",
  version: 1,
  title: "Welcome to the voxel map editor",
  body: "A voxel map is built from blocks placed on layers. " +
    "Each block takes its faces from a tile of the blockset texture, which you paint in the editor.\n\n" +
    "How do you want to start?",
  recommended: "quick",
  paths: [
    {
      id: "quick",
      title: "Quick start",
      effort: "About 1 minute",
      body: "Moving around, building and the tools.",
      tours: [basics]
    },
    {
      id: "full",
      title: "Full course",
      effort: `${MAP_TOURS.length} tours`,
      body: "Every tour, from your first block to templates.",
      tours: MAP_TOURS
    },
    {
      id: "explore",
      title: "Explore on my own",
      body: "No tour now. Panels tell you when they have one.",
      tours: []
    }
  ]
});
