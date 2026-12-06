// Import Third-party Dependencies
import {
  golemIntent,
  golemKind,
  type GolemIntents,
  type GolemKindContribution
} from "@jolly-pixel/golem.kit";

// Import Internal Dependencies
import { textEditableKind } from "../network/textEditableKind.ts";
import {
  CodeAsset,
  type CodeKind
} from "./CodeAsset.ts";
import {
  checkInputSchema,
  replaceInputSchema,
  writeInputSchema
} from "./TextInputs.ts";
import {
  TEXT_GUIDE,
  TEXT_INTENTS
} from "./textGolemKind.ts";

// CONSTANTS
const kCheckAnswer = "the lint and type diagnostics of the file after the " +
  "edit, with their line and column, and how many are errors and warnings.";
const kCodeIntents: GolemIntents<CodeAsset> = {
  lines: TEXT_INTENTS.lines,
  replace: golemIntent({
    description: "Replace a piece of the text. The search text must " +
      "appear exactly once unless all is true: copy enough surrounding " +
      "lines to make it unique. Fails when it is not found. Answers the " +
      `number of occurrences replaced and ${kCheckAnswer}`,
    input: replaceInputSchema,
    run: async(asset: CodeAsset, input) => {
      const replaced = await asset.replace(input);

      return {
        replaced,
        ...await asset.check()
      };
    }
  }),
  write: golemIntent({
    description: "Replace the whole text. Only the changed part is sent, " +
      `but prefer replace for small changes. Answers ${kCheckAnswer}`,
    input: writeInputSchema,
    run: async(asset: CodeAsset, input) => {
      await asset.write(input);

      return asset.check();
    }
  }),
  check: golemIntent({
    description: "Lint and type-check the file as it is now, with the " +
      `project's rules. Answers ${kCheckAnswer}`,
    input: checkInputSchema,
    run: (asset: CodeAsset) => asset.check()
  })
};

export function codeGolemKind<TKind extends CodeKind>(
  kind: TKind
): GolemKindContribution<CodeAsset<TKind>> {
  return golemKind(textEditableKind(kind), CodeAsset<TKind>, {
    guide: TEXT_GUIDE,
    intents: kCodeIntents
  });
}
