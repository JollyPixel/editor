// Import Third-party Dependencies
import {
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import {
  benchProtocols,
  strokeCommand
} from "./_fixtures.ts";
import { MessageParser } from "../src/protocol/message/MessageParser.ts";

// CONSTANTS
const kVariantCounts = [1, 10, 30];

const suite = defineSuite("network / MessageParser", (bench) => {
  const sink: unknown[] = [];

  for (const variants of kVariantCounts) {
    const { inbound, outbound } = benchProtocols(variants);
    const inboundParser = MessageParser.fromProtocol(inbound);
    const outboundParser = MessageParser.fromProtocol(outbound);
    const command = strokeCommand(variants - 1);
    const broadcast = {
      type: "command",
      data: command,
      version: 1
    };

    bench
      .add(`inbound command [${variants} variants]`, () => {
        sink[0] = inboundParser.parse(command);
      })
      .add(`outbound command [${variants} variants]`, () => {
        sink[0] = outboundParser.parse(broadcast);
      });
  }

  return () => {
    sink.length = 0;
  };
});

export default suite;

if (import.meta.main) {
  await runSuites([suite]);
}
