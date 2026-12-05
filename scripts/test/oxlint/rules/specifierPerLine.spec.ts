// Import Internal Dependencies
import { specifierPerLine } from "../../../oxlint/rules/specifierPerLine.ts";
import { ruleTester } from "../../helpers/ruleTester.ts";

ruleTester.run("specifier-per-line", specifierPerLine, {
  valid: [
    "import { a, b } from \"x\";",
    "import x, * as y from \"x\";",
    "import {\n  a,\n  b,\n  type C\n} from \"x\";",
    "export { a, b } from \"x\";",
    "export const a = 1;"
  ],
  invalid: [
    {
      code: "import { a, b, type C } from \"x\";",
      output: "import {\n  a,\n  b,\n  type C\n} from \"x\";",
      errors: 1
    },
    {
      code: "import x, {\n  a, b,\n  c\n} from \"x\";",
      output: "import x, {\n  a,\n  b,\n  c\n} from \"x\";",
      errors: 1
    },
    {
      code: "export { a, b as B, c } from \"x\";",
      output: "export {\n  a,\n  b as B,\n  c\n} from \"x\";",
      errors: 1
    }
  ]
});
