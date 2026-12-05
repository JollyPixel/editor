// Import Internal Dependencies
import type { Rule } from "../Rule.ts";

// CONSTANTS
const kMaxInline = 2;

interface Ranged {
  type: string;
  range: [number, number];
}

export const specifierPerLine: Rule = {
  meta: {
    type: "layout",
    fixable: "whitespace",
    docs: {
      description: "Put each named import or export on its own line when there are more than two"
    },
    messages: {
      sameLine: "Put each of these {{count}} named specifiers on its own line."
    },
    schema: []
  },
  create(context) {
    const text = context.sourceCode.text;

    function check(
      node: Ranged,
      specifiers: readonly Ranged[]
    ) {
      if (specifiers.length <= kMaxInline) {
        return;
      }

      const open = text.lastIndexOf("{", specifiers[0].range[0]);
      const close = text.indexOf("}", specifiers[specifiers.length - 1].range[1]);
      const gaps = [
        text.slice(open, specifiers[0].range[0]),
        ...specifiers.slice(1).map(
          (specifier, index) => text.slice(specifiers[index].range[1], specifier.range[0])
        )
      ];
      if (gaps.every((gap) => gap.includes("\n"))) {
        return;
      }

      const lines = specifiers.map((specifier) => `  ${text.slice(...specifier.range)}`);
      context.report({
        node: node as never,
        messageId: "sameLine",
        data: { count: String(specifiers.length) },
        fix: (fixer) => fixer.replaceTextRange(
          [open, close + 1],
          `{\n${lines.join(",\n")}\n}`
        )
      });
    }

    return {
      ImportDeclaration(node) {
        const specifiers = node.specifiers as readonly Ranged[];
        check(node, specifiers.filter((specifier) => specifier.type === "ImportSpecifier"));
      },
      ExportNamedDeclaration(node) {
        if (node.declaration === null) {
          check(node, node.specifiers as readonly Ranged[]);
        }
      }
    };
  }
};
