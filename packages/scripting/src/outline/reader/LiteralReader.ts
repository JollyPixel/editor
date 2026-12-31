// Import Third-party Dependencies
import {
  Node,
  SyntaxKind,
  type ObjectLiteralExpression
} from "ts-morph";

// Import Internal Dependencies
import type { ScriptPropertyValue } from "../ScriptOutline.schema.ts";

type Scalar = string | number | boolean;

// CONSTANTS
const kVectorAxes = ["x", "y", "z", "w"];

export class LiteralReader {
  static value(
    node: Node | undefined
  ): ScriptPropertyValue | null {
    if (Node.isParenthesizedExpression(node) || Node.isAsExpression(node)) {
      return LiteralReader.value(node.getExpression());
    }
    if (Node.isObjectLiteralExpression(node)) {
      return LiteralReader.#vector(node);
    }
    if (Node.isArrayLiteralExpression(node)) {
      return LiteralReader.#scalars(node.getElements());
    }
    if (Node.isNewExpression(node) || Node.isCallExpression(node)) {
      return LiteralReader.#arguments(node.getArguments());
    }

    return LiteralReader.scalar(node);
  }

  static scalar(
    node: Node | undefined
  ): Scalar | null {
    if (
      Node.isNumericLiteral(node) ||
      Node.isStringLiteral(node) ||
      Node.isNoSubstitutionTemplateLiteral(node) ||
      Node.isTrueLiteral(node) ||
      Node.isFalseLiteral(node)
    ) {
      return node.getLiteralValue();
    }
    if (
      Node.isPrefixUnaryExpression(node) &&
      node.getOperatorToken() === SyntaxKind.MinusToken
    ) {
      const operand = node.getOperand();

      return Node.isNumericLiteral(operand) ? -operand.getLiteralValue() : null;
    }

    return null;
  }

  static #scalars(
    nodes: readonly Node[]
  ): Scalar[] | null {
    const values = nodes.map((node) => LiteralReader.scalar(node));

    return values.every((value) => value !== null) ? values : null;
  }

  static #arguments(
    nodes: readonly Node[]
  ): ScriptPropertyValue | null {
    const [first] = nodes;
    if (nodes.length === 1 && Node.isObjectLiteralExpression(first)) {
      return LiteralReader.#record(first);
    }
    const values = LiteralReader.#scalars(nodes);

    return values?.length === 1 && typeof values[0] === "string" ? values[0] : values;
  }

  static #vector(
    literal: ObjectLiteralExpression
  ): number[] | null {
    const record = LiteralReader.#record(literal) ?? {};
    const size = Object.keys(record).length;
    const values = kVectorAxes.slice(0, size).map((axis) => record[axis]);

    return size >= 2 &&
      size <= kVectorAxes.length &&
      values.every((value) => typeof value === "number") ?
      values :
      null;
  }

  static #record(
    literal: ObjectLiteralExpression
  ): Record<string, Scalar> | null {
    const record: Record<string, Scalar> = {};
    for (const property of literal.getProperties()) {
      if (!Node.isPropertyAssignment(property)) {
        return null;
      }
      const name = property.getNameNode();
      const value = LiteralReader.scalar(property.getInitializer());
      if (value === null || !(Node.isIdentifier(name) || Node.isStringLiteral(name))) {
        return null;
      }
      record[Node.isIdentifier(name) ? name.getText() : name.getLiteralValue()] = value;
    }

    return record;
  }
}
