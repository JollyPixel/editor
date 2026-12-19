// Import Third-party Dependencies
import {
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import {
  strokeCommand,
  type BenchCommand
} from "./_fixtures.ts";
import { KeyedCommandArbiter } from "../src/index.ts";

// CONSTANTS
const kKeyCounts = [1, 32, 1024];

const suite = defineSuite("network / KeyedCommandArbiter", (bench) => {
  for (const keys of kKeyCounts) {
    const arbiter = new KeyedCommandArbiter<BenchCommand, null>({
      accepts: () => true,
      writes: ({ xy }) => {
        return { keys: xy.map(String) };
      },
      narrow: (command, keep) => {
        return {
          ...command,
          xy: keep.map((index) => command.xy[index])
        };
      }
    });
    const authors = ["ada", "bob"].map(
      (clientId) => strokeCommand(0, 1, clientId, keys)
    );
    let version = 0;

    bench.add(`admit then commit [${keys} keys, 2 authors]`, () => {
      const admission = arbiter.admit(null, authors[version % authors.length]);
      version++;
      admission?.commit(version);
    });
  }
});

export default suite;

if (import.meta.main) {
  await runSuites([suite]);
}
