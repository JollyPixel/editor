// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import { MakerSquirrel } from "@electron-forge/maker-squirrel";
import { MakerZIP } from "@electron-forge/maker-zip";

// CONSTANTS
const kPackagedFiles =
  /^\/(package\.json|assets(\/icon\.(png|ico))?|dist(\/(main|preload|renderer)(\/.*)?)?)$/;
const kIcon = path.join(import.meta.dirname, "assets", "icon");

export default {
  packagerConfig: {
    asar: true,
    prune: false,
    icon: kIcon,
    ignore: (file: string) => file !== "" && !kPackagedFiles.test(file),
    extraResource: ["out/resources/server"]
  },
  makers: [
    new MakerSquirrel({
      name: "JollyPixel",
      setupIcon: `${kIcon}.ico`
    }),
    new MakerZIP({}, ["darwin", "linux"])
  ]
};
