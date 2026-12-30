// Import Third-party Dependencies
import type {
  ClassDeclaration,
  Expression,
  MethodDeclaration,
  Node,
  ObjectLiteralExpression,
  PropertyDeclaration,
  SourceFile,
  TypeNode
} from "ts-morph";

// Import Internal Dependencies
import { isRelativeSpecifier } from "../../imports/ScriptImportPolicy.ts";
import type {
  ScriptBehavior,
  ScriptMember,
  ScriptOutline,
  ScriptParameter,
  ScriptProperty,
  ScriptPropertyValue
} from "../ScriptOutline.schema.ts";

type TsMorph = typeof import("ts-morph");

interface Outliner {
  readonly morph: TsMorph;
  readonly project: InstanceType<TsMorph["Project"]>;
}

// CONSTANTS
const kSourceFileName = "script.ts";
const kPropertyDecorator = "SceneProperty";
const kRequiresDecorator = "Requires";
const kBehaviorClass = "Behavior";
const kDefaultExport = "default";
const kVectorAxes = ["x", "y", "z", "w"] as const;
const kSignalClass = /(?:^|\.)SignalEvent$/;
const kLifecycleMethods = new Set([
  "bind",
  "awake",
  "start",
  "update",
  "fixedUpdate",
  "destroy",
  "onDestroy"
]);

let outliner: Promise<Outliner> | null = null;

export async function readScriptOutline(
  text: string
): Promise<ScriptOutline | null> {
  outliner ??= import("ts-morph").then((morph) => {
    return {
      morph,
      project: new morph.Project({
        useInMemoryFileSystem: true,
        skipAddingFilesFromTsConfig: true,
        skipLoadingLibFiles: true
      })
    };
  });
  const { morph, project } = await outliner;
  const sourceFile = project.createSourceFile(kSourceFileName, text, {
    overwrite: true
  });

  const names = new ClassNames(morph, sourceFile);
  const behaviors: ScriptBehavior[] = [];
  for (const declaration of sourceFile.getClasses()) {
    const behavior = readBehavior(morph, declaration, names);
    if (behavior === null) {
      continue;
    }
    for (const name of names.exported(declaration)) {
      behaviors.push({
        name,
        ...behavior
      });
    }
  }

  return { behaviors };
}

type ImportOrigin = "script" | "package";

interface NamedClass {
  name: string;
  origin: ImportOrigin | "local" | "unknown";
}

interface ImportedClass {
  name: string;
  origin: ImportOrigin;
}

interface Lineage {
  bases: string[];
  family: "behavior" | "other" | "unknown";
}

class ClassNames {
  #morph: TsMorph;
  #sourceFile: SourceFile;
  #imported = new Map<string, ImportedClass>();
  #namespaces = new Map<string, ImportOrigin>();
  #aliases = new Map<string, string[]>();

  constructor(
    morph: TsMorph,
    sourceFile: SourceFile
  ) {
    this.#morph = morph;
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

    const names = new Set(this.#aliases.get(name));
    if (declaration.hasExportKeyword() && !declaration.hasDefaultKeyword()) {
      names.add(name);
    }
    names.delete(kDefaultExport);

    return [...names];
  }

  find(
    node: Node | undefined
  ): NamedClass | null {
    const is = this.#morph.Node;
    if (is.isIdentifier(node)) {
      const local = node.getText();

      return this.#imported.get(local) ?? {
        name: local,
        origin: this.#sourceFile.getClass(local) === undefined ? "unknown" : "local"
      };
    }

    return is.isPropertyAccessExpression(node) ? {
      name: node.getName(),
      origin: this.#namespaces.get(node.getExpression().getText()) ?? "unknown"
    } : null;
  }

  lineage(
    declaration: ClassDeclaration
  ): Lineage {
    const bases = new Set<string>();
    let current: ClassDeclaration | undefined = declaration;
    let family: Lineage["family"] = "other";
    while (current !== undefined) {
      const base: Node | undefined = current.getExtends()?.getExpression();
      if (base === undefined) {
        break;
      }

      const found = this.find(base);
      if (found === null) {
        family = "unknown";
        break;
      }
      if (bases.has(found.name)) {
        break;
      }

      bases.add(found.name);
      if (found.origin !== "local") {
        family = externalFamily(found);
        break;
      }
      current = this.#sourceFile.getClass(found.name);
    }

    return {
      bases: [...bases],
      family
    };
  }
}

function externalFamily(
  { name, origin }: NamedClass
): Lineage["family"] {
  if (name === kBehaviorClass) {
    return "behavior";
  }

  return origin === "package" ? "other" : "unknown";
}

function readBehavior(
  morph: TsMorph,
  declaration: ClassDeclaration,
  names: ClassNames
): Omit<ScriptBehavior, "name"> | null {
  const properties: ScriptProperty[] = [];
  const signals: ScriptMember[] = [];
  for (const property of declaration.getProperties()) {
    const read = readProperty(morph, property, names);
    if (read !== null) {
      properties.push(read);
    }
    const signal = readSignal(morph, property);
    if (signal !== null) {
      signals.push(signal);
    }
  }
  const { bases, family } = names.lineage(declaration);
  const certain = family === "behavior" || properties.length > 0;
  if (!certain && family === "other") {
    return null;
  }

  return {
    certain,
    bases,
    requires: readRequirements(declaration, names),
    properties,
    signals,
    methods: declaration.getMethods().flatMap(
      (method) => readMethod(morph, method) ?? []
    )
  };
}

function readRequirements(
  declaration: ClassDeclaration,
  names: ClassNames
): string[] {
  const requirements = new Set<string>();
  for (const decorator of declaration.getDecorators()) {
    if (decorator.getName() !== kRequiresDecorator) {
      continue;
    }
    for (const argument of decorator.getArguments()) {
      const found = names.find(argument);
      if (found !== null) {
        requirements.add(found.name);
      }
    }
  }

  return [...requirements];
}

function readSignal(
  morph: TsMorph,
  property: PropertyDeclaration
): ScriptMember | null {
  if (property.isStatic() || property.getName().startsWith("#")) {
    return null;
  }

  const is = morph.Node;
  const annotation = property.getTypeNode();
  const initializer = property.getInitializer();
  const annotated = is.isTypeReference(annotation) &&
    kSignalClass.test(annotation.getTypeName().getText());
  const constructed = is.isNewExpression(initializer) &&
    kSignalClass.test(initializer.getExpression().getText());
  if (!annotated && !constructed) {
    return null;
  }

  const [tuple] = [
    ...annotated ? annotation.getTypeArguments() : [],
    ...constructed ? initializer.getTypeArguments() : []
  ];

  return {
    key: property.getName(),
    params: readTupleParameters(morph, tuple)
  };
}

function readTupleParameters(
  morph: TsMorph,
  tuple: TypeNode | undefined
): ScriptParameter[] {
  const is = morph.Node;
  if (!is.isTupleTypeNode(tuple)) {
    return [];
  }

  return tuple.getElements().map((element, index) => {
    if (is.isNamedTupleMember(element)) {
      return {
        name: element.getName(),
        type: element.getTypeNode().getText()
      };
    }

    return {
      name: `arg${index}`,
      type: element.getText()
    };
  });
}

function readMethod(
  morph: TsMorph,
  method: MethodDeclaration
): ScriptMember | null {
  const key = method.getName();
  if (
    method.isStatic() ||
    key.startsWith("#") ||
    method.getScope() !== morph.Scope.Public ||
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

function readProperty(
  morph: TsMorph,
  property: PropertyDeclaration,
  names: ClassNames
): ScriptProperty | null {
  const decorator = property.getDecorator(kPropertyDecorator);
  const [options] = decorator?.getArguments() ?? [];
  if (options === undefined || !morph.Node.isObjectLiteralExpression(options)) {
    return null;
  }
  const literal: ObjectLiteralExpression = options;

  function findInitializer(
    key: string
  ): Expression | undefined {
    const assignment = literal.getProperty(key);

    return morph.Node.isPropertyAssignment(assignment) ?
      assignment.getInitializer() :
      undefined;
  }
  function option(
    key: string
  ): string | null {
    const value = findInitializer(key);

    return morph.Node.isStringLiteral(value) ||
      morph.Node.isNoSubstitutionTemplateLiteral(value) ?
      value.getLiteralValue() :
      null;
  }

  const typeNode = findInitializer("type");
  const classNode = morph.Node.isArrowFunction(typeNode) ? typeNode.getBody() : typeNode;
  const found = names.find(classNode);
  const type = option("type");
  const key = property.getName();
  const initializer = property.getInitializer();
  const described = {
    key,
    label: option("label") ?? key,
    description: option("description") ?? "",
    default: initializer === undefined ? null : readValue(morph, initializer)
  };
  if (type === "Vector3" && option("gizmo") === "point") {
    return {
      ...described,
      type,
      gizmo: "point"
    };
  }
  if (type !== null) {
    return {
      ...described,
      type
    };
  }

  return found === null || found.origin === "unknown" ? null : {
    ...described,
    component: found.name
  };
}

function readValue(
  morph: TsMorph,
  expression: Expression
): ScriptPropertyValue | null {
  const is = morph.Node;
  if (is.isObjectLiteralExpression(expression)) {
    return readVector(morph, expression);
  }
  if (is.isArrayLiteralExpression(expression)) {
    const items = expression.getElements().map((element) => readScalar(morph, element));

    return items.every((item) => item !== null) ? items : null;
  }
  if (is.isNewExpression(expression) || is.isCallExpression(expression)) {
    return readArguments(morph, expression.getArguments());
  }
  if (is.isParenthesizedExpression(expression)) {
    return readValue(morph, expression.getExpression());
  }
  if (is.isAsExpression(expression)) {
    return readValue(morph, expression.getExpression());
  }

  return readScalar(morph, expression);
}

function readVector(
  morph: TsMorph,
  literal: ObjectLiteralExpression
): number[] | null {
  const record = readRecord(morph, literal) ?? {};
  const size = Object.keys(record).length;
  const values = kVectorAxes.slice(0, size).map((axis) => record[axis]);

  return size >= 2 &&
    size <= kVectorAxes.length &&
    values.every((value) => typeof value === "number") ?
    values :
    null;
}

function readArguments(
  morph: TsMorph,
  args: Node[]
): ScriptPropertyValue | null {
  const [first, ...rest] = args;
  if (first !== undefined && rest.length === 0 && morph.Node.isObjectLiteralExpression(first)) {
    return readRecord(morph, first);
  }

  const items = args.map((argument) => readScalar(morph, argument));
  if (!items.every((item) => item !== null)) {
    return null;
  }
  const [single] = items;

  return items.length === 1 && typeof single === "string" ? single : items;
}

function readRecord(
  morph: TsMorph,
  literal: ObjectLiteralExpression
): Record<string, string | number | boolean> | null {
  const record: Record<string, string | number | boolean> = {};
  for (const property of literal.getProperties()) {
    if (!morph.Node.isPropertyAssignment(property)) {
      return null;
    }
    const name = property.getNameNode();
    const value = readScalar(morph, property.getInitializerOrThrow());
    if (value === null) {
      return null;
    }
    if (morph.Node.isIdentifier(name)) {
      record[name.getText()] = value;
    }
    else if (morph.Node.isStringLiteral(name)) {
      record[name.getLiteralValue()] = value;
    }
    else {
      return null;
    }
  }

  return record;
}

function readScalar(
  morph: TsMorph,
  node: Node
): string | number | boolean | null {
  const is = morph.Node;
  if (is.isNumericLiteral(node)) {
    return node.getLiteralValue();
  }
  if (is.isStringLiteral(node) || is.isNoSubstitutionTemplateLiteral(node)) {
    return node.getLiteralValue();
  }
  if (is.isTrueLiteral(node) || is.isFalseLiteral(node)) {
    return node.getLiteralValue();
  }
  if (
    is.isPrefixUnaryExpression(node) &&
    node.getOperatorToken() === morph.SyntaxKind.MinusToken
  ) {
    const operand = node.getOperand();

    return is.isNumericLiteral(operand) ? -operand.getLiteralValue() : null;
  }

  return null;
}
