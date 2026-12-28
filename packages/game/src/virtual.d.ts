declare module "virtual:jolly-pixel/contributions/runtime" {
  const contributions: readonly import("./player/runtimeContributions.ts").RuntimeContribution[];
  export default contributions;
}
