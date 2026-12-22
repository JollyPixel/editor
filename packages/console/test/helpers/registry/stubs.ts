// Import Internal Dependencies
import {
  bindProperty,
  type ConsoleNamespace,
  type ConsoleScalar
} from "#src/index.ts";

export function bindVariables<TState extends Record<string, ConsoleScalar>>(
  namespace: ConsoleNamespace,
  state: TState,
  descriptions: Partial<Record<keyof TState, string>> = {}
): TState {
  const values: Record<string, ConsoleScalar> = state;
  for (const name of Object.keys(state)) {
    const description = descriptions[name] ?? "";
    switch (typeof values[name]) {
      case "number":
        namespace.registerVariable(name, {
          type: "number",
          description,
          ...bindProperty(values as Record<string, number>, name)
        });
        break;
      case "boolean":
        namespace.registerVariable(name, {
          type: "boolean",
          description,
          ...bindProperty(values as Record<string, boolean>, name)
        });
        break;
      default:
        namespace.registerVariable(name, {
          type: "string",
          description,
          ...bindProperty(values as Record<string, string>, name)
        });
    }
  }

  return state;
}

export function stubCommands(
  namespace: ConsoleNamespace,
  descriptions: Record<string, string>
): void {
  for (const [name, description] of Object.entries(descriptions)) {
    namespace.registerCommand(name, {
      description,
      execute: () => undefined
    });
  }
}

export function registerBroken(
  namespace: ConsoleNamespace,
  name: string
): void {
  namespace.registerVariable(name, {
    type: "boolean",
    description: "",
    get: () => {
      throw new Error("not ready");
    },
    set: () => undefined
  });
}
