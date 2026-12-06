// Import Third-party Dependencies
import type { GolemKindList } from "@jolly-pixel/golem.kit";

// Import Internal Dependencies
import {
  SCRIPT_KIND,
  SHADER_KIND,
  TEXT_KIND
} from "../network/client.ts";
import type { CodeAsset } from "./CodeAsset.ts";
import { codeGolemKind } from "./codeGolemKind.ts";
import type { TextAsset } from "./TextAsset.ts";
import { textGolemKind } from "./textGolemKind.ts";

export * from "./CodeAsset.ts";
export * from "./TextAsset.ts";
export type * from "./TextInputs.ts";
export * from "./errors/TextMatchError.ts";

declare module "@jolly-pixel/golem.kit" {
  interface GolemAssets {
    script: CodeAsset<typeof SCRIPT_KIND>;
    shader: CodeAsset<typeof SHADER_KIND>;
    text: TextAsset<typeof TEXT_KIND>;
  }
}

export const GOLEM_KINDS: GolemKindList = [
  codeGolemKind(SCRIPT_KIND),
  codeGolemKind(SHADER_KIND),
  textGolemKind(TEXT_KIND)
];
