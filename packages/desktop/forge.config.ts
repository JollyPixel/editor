// Import Third-party Dependencies
import { MakerSquirrel } from "@electron-forge/maker-squirrel";
import { MakerZIP } from "@electron-forge/maker-zip";

// CONSTANTS
const kPackagedFiles = /^\/(package\.json|dist(\/(main|preload|renderer)(\/.*)?)?)$/;

export default {
  packagerConfig: {
    asar: true,
    prune: false,
    ignore: (file: string) => file !== "" && !kPackagedFiles.test(file),
    extraResource: ["out/resources/server"]
  },
  makers: [
    new MakerSquirrel({}),
    new MakerZIP({}, ["darwin", "linux"])
  ]
};
