// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ArgumentOrderError,
  CommandConsole,
  DuplicateArgumentError,
  InvalidIdentifierError,
  InvalidRestArgumentError,
  MissingEnumValuesError,
  bindProperty,
  type ArgDef
} from "#src/index.ts";
import {
  bindVariables,
  stubCommands
} from "../helpers/registry/stubs.ts";

function registerArgs(
  ...args: ArgDef[]
): void {
  new CommandConsole().registerCommand("cmd", {
    description: "",
    args,
    execute: () => undefined
  });
}

describe("validation", () => {
  test("accepts identifiers, joined with dots in a namespace path only", () => {
    const commands = new CommandConsole();
    for (const name of ["size", "_private", "auto-fetch", "flipY", "a1_b-2", "Z"]) {
      bindVariables(commands, { [name]: 1 });
      commands.registerNamespace(`pixelart.${name}`);

      assert.equal(commands.registry.resolveVariable(name)?.name, name);
      assert.equal(commands.registry.namespace(`pixelart.${name}`)?.name, name);
    }
  });

  test("rejects anything else as a name", () => {
    const commands = new CommandConsole();
    const names = ["", "1size", "-dash", "with space", "size!", "été", "brush.", ".size", "a..b", "a.1b"];
    for (const name of names) {
      assert.throws(() => commands.registerNamespace(name), InvalidIdentifierError, name);
      assert.throws(() => stubCommands(commands, { [name]: "" }), InvalidIdentifierError, name);
      assert.throws(() => bindVariables(commands, { [name]: 1 }), InvalidIdentifierError, name);
      assert.throws(() => registerArgs({ name, type: "string" }), InvalidIdentifierError, name);
    }
    assert.throws(() => stubCommands(commands, { "brush.grow": "" }), InvalidIdentifierError);
    assert.throws(() => bindVariables(commands, { "brush.size": 1 }), InvalidIdentifierError);
  });

  test("rejects arguments that cannot be bound", () => {
    assert.throws(() => registerArgs(
      { name: "a", type: "string" },
      { name: "b", type: "string", required: true }
    ), ArgumentOrderError);
    assert.throws(() => registerArgs(
      { name: "a", type: "string", required: true },
      { name: "a", type: "number" }
    ), DuplicateArgumentError);
    assert.throws(() => registerArgs(
      { name: "text", type: "string", rest: true },
      { name: "other", type: "string" }
    ), InvalidRestArgumentError);
    assert.throws(() => registerArgs(
      // @ts-expect-error
      { name: "count", type: "number", rest: true }
    ), InvalidRestArgumentError);
  });

  test("rejects an enum without values", () => {
    // @ts-expect-error
    assert.throws(() => registerArgs({ name: "mode", type: "enum" }), MissingEnumValuesError);
    assert.throws(() => registerArgs({ name: "mode", type: "enum", enumValues: [] }), MissingEnumValuesError);
    assert.throws(() => new CommandConsole().registerVariable("mode", {
      type: "enum",
      description: "",
      enumValues: [] as string[],
      get: () => "",
      set: () => undefined
    }), MissingEnumValuesError);
  });
});

describe("overwrites and handles", () => {
  test("an old handle leaves the registration that replaced it alone", () => {
    const commands = new CommandConsole();
    const { registry } = commands;
    function register(description: string) {
      return [
        commands.registerCommand("grow", { description, execute: () => undefined }),
        commands.registerVariable("FPS", {
          type: "number",
          description,
          get: () => 1,
          set: () => undefined
        })
      ];
    }

    const old = register("old");
    const fresh = register("new");
    old.forEach((handle) => handle.unregister());
    assert.equal(registry.resolveCommand("grow")?.description, "new");
    assert.equal(registry.resolveVariable("fps")?.description, "new");

    fresh.forEach((handle) => handle.unregister());
    assert.equal(registry.resolveCommand("grow"), undefined);
    assert.equal(registry.resolveVariable("fps"), undefined);
  });

  test("re-registering a namespace drops every entry of the old one", () => {
    const commands = new CommandConsole();
    const { registry } = commands;
    const old = commands.registerNamespace("brush", { description: "old" });
    stubCommands(old, { grow: "" });
    bindVariables(old, { size: 1 });

    const fresh = commands.registerNamespace("Brush", { description: "new" });
    old.unregister();

    assert.equal(registry.namespace("brush")?.description, "new");
    assert.equal(registry.resolveCommand("brush.grow"), undefined);
    assert.equal(registry.resolveVariable("brush.size"), undefined);

    bindVariables(fresh, { size: 1 });
    assert.ok(registry.resolveVariable("brush.size"));
    fresh.unregister();
    assert.equal(registry.namespace("brush"), undefined);
    assert.equal(registry.resolveVariable("brush.size"), undefined);
  });
});

test("names resolve in any case, keep the declared one and are shared across kinds", () => {
  const commands = new CommandConsole();
  const { registry } = commands;
  const git = commands.registerNamespace("Git");
  bindVariables(commands, { git: 1 });
  bindVariables(git, { autoFetch: true });
  stubCommands(commands, { git: "" });
  stubCommands(git, { fetch: "" });

  assert.equal(registry.resolveVariable("git.AUTOFETCH")?.name, "autoFetch");
  assert.equal(registry.resolveVariable("git.AUTOFETCH")?.address, "Git.autoFetch");
  assert.equal(registry.resolveVariable("git")?.kind, "variable");
  assert.equal(registry.resolveCommand("git")?.kind, "command");
  assert.equal(registry.resolveCommand("git.fetch")?.address, "Git.fetch");
  assert.equal(registry.resolveCommand("git.fetch.all"), undefined);
});

test("bindProperty reads and writes the property through its accessors", () => {
  let size = 1;
  const brush = {
    get size() {
      return size;
    },
    set size(value: number) {
      size = Math.min(value, 16);
    }
  };
  const binding = bindProperty(brush, "size");

  binding.set(99);
  assert.equal(size, 16);
  size = 4;
  assert.equal(binding.get(), 4);
});
