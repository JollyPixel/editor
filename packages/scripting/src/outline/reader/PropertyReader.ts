// Import Third-party Dependencies
import {
  Node,
  type ObjectLiteralExpression,
  type PropertyDeclaration
} from "ts-morph";

// Import Internal Dependencies
import type { ScriptProperty } from "../ScriptOutline.schema.ts";
import { LiteralReader } from "./LiteralReader.ts";
import type { ScriptNames } from "./ScriptNames.ts";

// CONSTANTS
const kPropertyDecorator = "SceneProperty";

export class PropertyReader {
  #names: ScriptNames;

  constructor(
    names: ScriptNames
  ) {
    this.#names = names;
  }

  read(
    fields: Iterable<PropertyDeclaration>
  ): ScriptProperty[] {
    const properties = new Map<string, ScriptProperty>();
    for (const field of fields) {
      const key = field.getName();
      const inherited = properties.get(key);
      const declared = this.#declared(field);
      if (declared !== null) {
        properties.set(key, declared);
      }
      else if (inherited !== undefined && !field.isStatic() && !field.hasDeclareKeyword()) {
        properties.set(key, {
          ...inherited,
          default: LiteralReader.value(field.getInitializer())
        });
      }
    }

    return [...properties.values()];
  }

  #declared(
    field: PropertyDeclaration
  ): ScriptProperty | null {
    const [options] = this.#names.decoratorArguments(field, kPropertyDecorator);
    if (!Node.isObjectLiteralExpression(options)) {
      return null;
    }

    const key = field.getName();
    const described = {
      key,
      label: this.#text(options, "label") ?? key,
      description: this.#text(options, "description") ?? "",
      default: LiteralReader.value(field.getInitializer())
    };
    const type = this.#text(options, "type");
    if (type !== null) {
      const point = type === "Vector3" && this.#text(options, "gizmo") === "point";

      return {
        ...described,
        type,
        ...point ? { gizmo: "point" } : {}
      };
    }

    const typeNode = this.#option(options, "type");
    const component = this.#names.find(
      Node.isArrowFunction(typeNode) ? typeNode.getBody() : typeNode
    );

    return component === null || component.origin === "unknown" ? null : {
      ...described,
      component: component.name
    };
  }

  #option(
    options: ObjectLiteralExpression,
    key: string
  ): Node | undefined {
    const assignment = options.getProperty(key);

    return Node.isPropertyAssignment(assignment) ? assignment.getInitializer() : undefined;
  }

  #text(
    options: ObjectLiteralExpression,
    key: string
  ): string | null {
    const value = LiteralReader.scalar(this.#option(options, key));

    return typeof value === "string" ? value : null;
  }
}
