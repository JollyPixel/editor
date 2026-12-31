// Import Third-party Dependencies
import {
  Node,
  type PropertyDeclaration,
  type VariableDeclaration
} from "ts-morph";

// Import Internal Dependencies
import type { ScriptMember } from "../ScriptOutline.schema.ts";
import type { ScriptNames } from "./ScriptNames.ts";

// CONSTANTS
const kSignalClass = "SignalEvent";

export class SignalReader {
  #names: ScriptNames;

  constructor(
    names: ScriptNames
  ) {
    this.#names = names;
  }

  read(
    declaration: PropertyDeclaration | VariableDeclaration
  ): ScriptMember | null {
    const annotation = declaration.getTypeNode();
    const initializer = declaration.getInitializer();
    const annotated = Node.isTypeReference(annotation) &&
      this.#names.find(annotation.getTypeName())?.name === kSignalClass;
    const constructed = Node.isNewExpression(initializer) &&
      this.#names.find(initializer.getExpression())?.name === kSignalClass;
    if (!annotated && !constructed) {
      return null;
    }

    const [tuple] = [
      ...annotated ? annotation.getTypeArguments() : [],
      ...constructed ? initializer.getTypeArguments() : []
    ];
    const elements = Node.isTupleTypeNode(tuple) ? tuple.getElements() : [];

    return {
      key: declaration.getName(),
      params: elements.map((element, index) => {
        const named = Node.isNamedTupleMember(element);

        return {
          name: named ? element.getName() : `arg${index}`,
          type: (named ? element.getTypeNode() : element).getText()
        };
      })
    };
  }
}
