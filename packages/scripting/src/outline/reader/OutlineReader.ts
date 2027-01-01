// Import Third-party Dependencies
import {
  Project,
  VariableDeclarationKind
} from "ts-morph";

// Import Internal Dependencies
import type { ScriptOutline } from "../ScriptOutline.schema.ts";
import { BehaviorReader } from "./BehaviorReader.ts";
import { ScriptNames } from "./ScriptNames.ts";
import { SignalReader } from "./SignalReader.ts";

// CONSTANTS
const kSourceFileName = "script.ts";
const kProject = new Project({
  useInMemoryFileSystem: true,
  skipAddingFilesFromTsConfig: true,
  skipLoadingLibFiles: true
});

export class OutlineReader {
  static read(
    text: string
  ): ScriptOutline {
    const sourceFile = kProject.createSourceFile(kSourceFileName, text, {
      overwrite: true
    });
    const names = new ScriptNames(sourceFile);
    const reader = new BehaviorReader(names);
    const signals = new SignalReader(names);

    return {
      behaviors: sourceFile.getClasses().flatMap((declaration) => {
        const behavior = reader.read(declaration);

        return behavior === null ? [] : names.exported(declaration).map((name) => {
          return {
            name,
            ...behavior
          };
        });
      }),
      signals: sourceFile.getVariableStatements()
        .filter((statement) => statement.getDeclarationKind() === VariableDeclarationKind.Const)
        .flatMap((statement) => statement.getDeclarations())
        .flatMap((declaration) => {
          const signal = signals.read(declaration);

          return signal === null ? [] : names.exportedConstant(declaration).map((key) => {
            return {
              ...signal,
              key
            };
          });
        })
    };
  }
}
