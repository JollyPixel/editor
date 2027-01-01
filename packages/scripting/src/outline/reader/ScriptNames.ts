// Import Third-party Dependencies
import {
  Node,
  type ClassDeclaration,
  type DecoratableNode,
  type SourceFile,
  type VariableDeclaration
} from "ts-morph";

// Import Internal Dependencies
import { isRelativeSpecifier } from "../../imports/ScriptImportPolicy.ts";

type ImportOrigin = "script" | "package";

export interface NameReference {
  name: string;
  origin: ImportOrigin | "local" | "unknown";
}

export interface Lineage {
  declarations: ClassDeclaration[];
  bases: string[];
  family: "behavior" | "other" | "unknown";
}

// CONSTANTS
const kBehaviorClass = "Behavior";
const kDefaultExport = "default";

export class ScriptNames {
  #sourceFile: SourceFile;
  #imported = new Map<string, NameReference>();
  #namespaces = new Map<string, ImportOrigin>();
  #aliases = new Map<string, string[]>();

  constructor(
    sourceFile: SourceFile
  ) {
    this.#sourceFile = sourceFile;
    for (const imported of sourceFile.getImportDeclarations()) {
      const origin = isRelativeSpecifier(imported.getModuleSpecifierValue()) ?
        "script" :
        "package";
      for (const specifier of imported.getNamedImports()) {
        const name = specifier.getName();
        this.#imported.set(specifier.getAliasNode()?.getText() ?? name, {
          name,
          origin
        });
      }
      const namespace = imported.getNamespaceImport()?.getText();
      if (namespace !== undefined) {
        this.#namespaces.set(namespace, origin);
      }
    }
    for (const exported of sourceFile.getExportDeclarations()) {
      if (exported.hasModuleSpecifier() || exported.isTypeOnly()) {
        continue;
      }
      for (const specifier of exported.getNamedExports()) {
        const name = specifier.getName();
        const aliases = this.#aliases.get(name) ?? [];
        aliases.push(specifier.getAliasNode()?.getText() ?? name);
        this.#aliases.set(name, aliases);
      }
    }
  }

  exported(
    declaration: ClassDeclaration
  ): string[] {
    const name = declaration.getName();
    if (name === undefined || declaration.isAbstract()) {
      return [];
    }

    return this.#exportedNames(
      name,
      declaration.hasExportKeyword() && !declaration.hasDefaultKeyword()
    );
  }

  exportedConstant(
    declaration: VariableDeclaration
  ): string[] {
    return this.#exportedNames(
      declaration.getName(),
      declaration.getVariableStatement()?.hasExportKeyword() ?? false
    );
  }

  #exportedNames(
    name: string,
    inline: boolean
  ): string[] {
    const names = new Set(this.#aliases.get(name));
    if (inline) {
      names.add(name);
    }
    names.delete(kDefaultExport);

    return [...names];
  }

  find(
    node: Node | undefined
  ): NameReference | null {
    if (Node.isIdentifier(node)) {
      const local = node.getText();

      return this.#imported.get(local) ?? {
        name: local,
        origin: this.#sourceFile.getClass(local) === undefined ? "unknown" : "local"
      };
    }
    if (Node.isPropertyAccessExpression(node)) {
      return {
        name: node.getName(),
        origin: this.#namespaces.get(node.getExpression().getText()) ?? "unknown"
      };
    }

    return Node.isQualifiedName(node) ? {
      name: node.getRight().getText(),
      origin: this.#namespaces.get(node.getLeft().getText()) ?? "unknown"
    } : null;
  }

  decoratorArguments(
    node: DecoratableNode,
    decoratorName: string
  ): Node[] {
    return node.getDecorators().flatMap((decorator) => {
      const callee = decorator.getCallExpression()?.getExpression();

      return this.find(callee)?.name === decoratorName ? decorator.getArguments() : [];
    });
  }

  lineage(
    declaration: ClassDeclaration
  ): Lineage {
    const declarations = new Set<ClassDeclaration>();
    const bases = new Set<string>();
    let current: ClassDeclaration | undefined = declaration;
    let family: Lineage["family"] = "other";
    while (current !== undefined && !declarations.has(current)) {
      declarations.add(current);
      const base: Node | undefined = current.getExtends()?.getExpression();
      if (base === undefined) {
        break;
      }

      const found = this.find(base);
      if (found === null) {
        family = "unknown";
        break;
      }

      bases.add(found.name);
      if (found.origin === "local") {
        current = this.#sourceFile.getClass(found.name);
        continue;
      }

      if (found.name === kBehaviorClass) {
        family = "behavior";
      }
      else if (found.origin !== "package") {
        family = "unknown";
      }
      break;
    }

    return {
      declarations: [...declarations],
      bases: [...bases],
      family
    };
  }
}
