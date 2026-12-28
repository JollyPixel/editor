// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { setPasswordHashing } from "#src/node.ts";

// CONSTANTS
const kDefaultSeed = 20261003;
const kDefaultRuns = 100;

setPasswordHashing("weak");
fc.configureGlobal({
  seed: Number(process.env.FC_SEED ?? kDefaultSeed),
  numRuns: Number(process.env.FC_RUNS ?? kDefaultRuns)
});
