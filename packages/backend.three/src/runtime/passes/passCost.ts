// Import Internal Dependencies
import type { RenderPass } from "./PassInspector.ts";

export function passKey(
  pass: Pick<RenderPass, "kind" | "name">
): string {
  return `${pass.kind}:${pass.name}`;
}

export function passCost(
  cpu: number,
  gpu: number | null
): number {
  return Math.max(cpu, gpu ?? 0);
}
