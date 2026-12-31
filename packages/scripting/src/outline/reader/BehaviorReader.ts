// Import Third-party Dependencies
import {
  Node,
  Scope,
  type ClassDeclaration,
  type MethodDeclaration,
  type PropertyDeclaration
} from "ts-morph";

// Import Internal Dependencies
import type {
  ScriptBehavior,
  ScriptMember
} from "../ScriptOutline.schema.ts";
import { PropertyReader } from "./PropertyReader.ts";
import type { ScriptNames } from "./ScriptNames.ts";

// CONSTANTS
const kRequiresDecorator = "Requires";
const kSignalClass = "SignalEvent";
const kLifecycleMethods = new Set([
  "bind",
  "awake",
  "start",
  "update",
  "fixedUpdate",
  "destroy",
  "onDestroy"
]);

export class BehaviorReader {
  #names: ScriptNames;
  #properties: PropertyReader;

  constructor(
    names: ScriptNames
  ) {
    this.#names = names;
    this.#properties = new PropertyReader(names);
  }

  read(
    declaration: ClassDeclaration
  ): Omit<ScriptBehavior, "name"> | null {
    const { declarations, bases, family } = this.#names.lineage(declaration);
    const parentsFirst = declarations.toReversed();
    const fields = parentsFirst.flatMap((parent) => parent.getProperties());
    const properties = this.#properties.read(fields);
    const certain = family === "behavior" || properties.length > 0;
    if (!certain && family === "other") {
      return null;
    }

    const requirements = parentsFirst
      .flatMap((parent) => this.#names.decoratorArguments(parent, kRequiresDecorator))
      .flatMap((argument) => this.#names.find(argument)?.name ?? []);
    const signals = fields.flatMap((field) => this.#signal(field) ?? []);
    const methods = parentsFirst
      .flatMap((parent) => parent.getMethods())
      .flatMap((method) => this.#method(method) ?? []);

    return {
      certain,
      bases,
      requires: [...new Set(requirements)],
      properties,
      signals: this.#latest(signals),
      methods: this.#latest(methods)
    };
  }

  #latest(
    members: ScriptMember[]
  ): ScriptMember[] {
    return [...new Map(members.map((member) => [member.key, member])).values()];
  }

  #signal(
    field: PropertyDeclaration
  ): ScriptMember | null {
    const key = field.getName();
    if (field.isStatic() || key.startsWith("#")) {
      return null;
    }

    const annotation = field.getTypeNode();
    const initializer = field.getInitializer();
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
      key,
      params: elements.map((element, index) => {
        const named = Node.isNamedTupleMember(element);

        return {
          name: named ? element.getName() : `arg${index}`,
          type: (named ? element.getTypeNode() : element).getText()
        };
      })
    };
  }

  #method(
    method: MethodDeclaration
  ): ScriptMember | null {
    const key = method.getName();
    if (
      method.isStatic() ||
      key.startsWith("#") ||
      method.getScope() !== Scope.Public ||
      kLifecycleMethods.has(key)
    ) {
      return null;
    }

    return {
      key,
      params: method.getParameters().map((parameter) => {
        return {
          name: parameter.getName(),
          type: parameter.getTypeNode()?.getText() ?? ""
        };
      })
    };
  }
}
