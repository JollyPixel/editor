// Import Internal Dependencies
import type { Rule } from "../Rule.ts";

export const noTopLevelAwait: Rule = {
  meta: {
    type: "problem",
    docs: {
      description: "Forbid top-level `await`, which deadlocks a built editor page"
    },
    messages: {
      topLevel: "A top-level `await` deadlocks the built editor page while dev works. " +
        "Await inside the mount or an async function instead."
    },
    schema: []
  },
  create(context) {
    let depth = 0;
    function enter() {
      depth++;
    }
    function exit() {
      depth--;
    }
    function report(
      node: NonNullable<Parameters<typeof context.report>[0]["node"]>
    ) {
      if (depth === 0) {
        context.report({
          node,
          messageId: "topLevel"
        });
      }
    }

    return {
      FunctionDeclaration: enter,
      "FunctionDeclaration:exit": exit,
      FunctionExpression: enter,
      "FunctionExpression:exit": exit,
      ArrowFunctionExpression: enter,
      "ArrowFunctionExpression:exit": exit,
      AwaitExpression: report,
      ForOfStatement(node) {
        if (node.await) {
          report(node);
        }
      },
      VariableDeclaration(node) {
        if (node.kind === "await using") {
          report(node);
        }
      }
    };
  }
};
