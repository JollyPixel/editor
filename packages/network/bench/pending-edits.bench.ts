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
import { CommandIntegrator } from "../src/client/command/CommandIntegrator.ts";
import {
  PendingLedger,
  type LedgerEntry
} from "../src/client/command/PendingLedger.ts";

// CONSTANTS
const kSelf = "self";
const kWorkloads = [
  { pending: 1, keys: 32 },
  { pending: 8, keys: 32 },
  { pending: 8, keys: 1024 },
  { pending: 64, keys: 32 }
];
const kBurst = 64;

const suite = defineSuite("network / Pending edits", (bench) => {
  let applied = 0;

  for (const { pending, keys } of kWorkloads) {
    const ledger = new PendingLedger<BenchCommand>();
    for (let index = 0; index < pending; index++) {
      ledger.add(sentEntry(index + 1, keys));
    }
    const integrator = new CommandIntegrator<BenchCommand>({
      ledger,
      reconciler: {
        keys: ({ clientId, xy }) => xy.map((value) => `${clientId}:${value}`),
        narrow: () => null,
        revert: () => true,
        replay: () => true
      },
      apply: () => {
        applied++;
      },
      resync: () => undefined,
      unreplayable: () => undefined
    });
    const remote = strokeCommand(0, 1, "peer", keys);

    bench.add(`integrate remote [${pending} pending, ${keys} keys]`, () => {
      integrator.integrate(remote, 1);
    });
  }

  bench.add(`send then acknowledge a burst of ${kBurst}`, () => {
    const ledger = new PendingLedger<BenchCommand>();
    for (let seq = 1; seq <= kBurst; seq++) {
      ledger.add(sentEntry(seq, 1));
    }
    for (let seq = 1; seq <= kBurst; seq++) {
      ledger.acknowledge(kSelf, seq);
    }
  });

  return () => {
    if (applied === 0) {
      throw new Error("no remote command was applied");
    }
  };
});

export default suite;

function sentEntry(
  seq: number,
  keys: number
): LedgerEntry<BenchCommand> {
  return {
    command: strokeCommand(0, seq, kSelf, keys),
    receipt: null,
    sent: true,
    applied: true
  };
}

if (import.meta.main) {
  await runSuites([suite]);
}
