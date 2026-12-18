// Import Node.js Dependencies
import fs from "node:fs";
import path from "node:path";

// CONSTANTS
const kSkippedDirectories = new Set(["node_modules", "dist", "coverage", "public"]);
const kSeparateProjects = new Set(["docs"]);

export function findCheckConfigs(
  root: string,
  directory = root
): string[] {
  const checkConfig = path.join(root, "tsconfig", "check.json");
  function extendsCheckConfig(
    configPath: string
  ): boolean {
    const { extends: parents = [] } = JSON.parse(fs.readFileSync(configPath, "utf8"));

    return [parents].flat().some((parent: string) => {
      if (!parent.startsWith(".")) {
        return false;
      }
      const parentPath = path.resolve(path.dirname(configPath), parent);

      return parentPath === checkConfig || extendsCheckConfig(parentPath);
    });
  }

  const configs = fs.globSync("**/tsconfig.json", {
    cwd: directory,
    exclude: (entry) => {
      const name = path.basename(entry);

      return kSkippedDirectories.has(name) ||
        name.startsWith(".") ||
        (directory === root && kSeparateProjects.has(entry));
    }
  }).map((config) => path.join(directory, config));
  const checked = configs.filter(extendsCheckConfig);
  const uncovered = configs.filter((config) => !checked.some(
    (other) => other.startsWith(path.dirname(config) + path.sep)
  ));

  return [...new Set([...checked, ...uncovered])].sort();
}
