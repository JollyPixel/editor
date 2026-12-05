// Import Internal Dependencies
import { noTopLevelAwait } from "../../../oxlint/rules/noTopLevelAwait.ts";
import { ruleTester } from "../../helpers/ruleTester.ts";

ruleTester.run("no-top-level-await", noTopLevelAwait, {
  valid: [
    "async function mount() { await load(); }",
    "export const mount = async() => { for await (const x of xs) {} };",
    "class Editor { async mount() { await using lease = await open(); } }",
    "const run = async function() { await load(); };"
  ],
  invalid: [
    {
      code: "const kinds = await load();",
      errors: 1
    },
    {
      code: "export {}; for await (const chunk of stream) {}",
      errors: 1
    },
    {
      code: "await using lease = open();",
      errors: 1
    },
    {
      code: "if (ready) { await boot(); }",
      errors: 1
    }
  ]
});
