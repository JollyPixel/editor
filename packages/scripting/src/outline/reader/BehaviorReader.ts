// Import Third-party Dependencies
import {
  Scope,
  type ClassDeclaration,
  type MethodDeclaration
} from "ts-morph";

// Import Internal Dependencies
import type {
  ScriptBehavior,
  ScriptMember
} from "../ScriptOutline.schema.ts";
import { PropertyReader } from "./PropertyReader.ts";
import type { ScriptNames } from "./ScriptNames.ts";
import { SignalReader } from "./SignalReader.ts";

// CONSTANTS
const kRequiresDecorator = "Requires";
const kLifecycleMethods = new Set([
  "awake",
  "start",
  "update",
  "fixedUpdate",
  "onDestroy"
]);

export class BehaviorReader {
  #names: ScriptNames;
  #properties: PropertyReader;
  #signals: SignalReader;

  constructor(
    names: ScriptNames
  ) {
    this.#names = names;
    this.#properties = new PropertyReader(names);
    this.#signals = new SignalReader(names);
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
    const signals = fields
      .filter((field) => !field.isStatic() && !field.getName().startsWith("#"))
      .flatMap((field) => this.#signals.read(field) ?? []);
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
