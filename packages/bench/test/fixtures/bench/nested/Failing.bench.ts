// Import Internal Dependencies
import { defineSuite } from "../../../../src/index.ts";

export default defineSuite("fixtures / failing", (bench) => {
  bench.add("failing", () => {
    throw new Error("boom");
  });
});
