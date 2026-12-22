// Import Internal Dependencies
import { CommandLifetime } from "./CommandLifetime.ts";
import type {
  ArgDef,
  CommandDef,
  RegisteredCommand,
  RegisteredMember,
  RegisteredNamespace,
  RegisteredVariable,
  RegistrationHandle,
  VariableDef
} from "./types.ts";
import {
  assertArgs,
  assertIdentifier,
  assertVariableDef
} from "./validation.ts";

interface CommandSlot {
  command: RegisteredCommand;
  lifetime: CommandLifetime;
}

export interface NamespaceEntryOptions {
  address: string;
  description?: string;
  implicit?: boolean;
  onChange: () => void;
}

export class NamespaceEntry implements RegisteredNamespace {
  readonly kind = "namespace";
  readonly name: string;
  readonly address: string;
  readonly description: string;
  readonly implicit: boolean;

  #prefix: string;
  #onChange: () => void;
  #commands = new Map<string, CommandSlot>();
  #variables = new Map<string, RegisteredVariable>();
  #commandList: RegisteredCommand[] | null = null;
  #memberList: RegisteredMember[] | null = null;

  constructor(
    options: NamespaceEntryOptions
  ) {
    const { address } = options;
    this.name = address.slice(address.lastIndexOf(".") + 1);
    this.address = address;
    this.description = options.description ?? "";
    this.implicit = options.implicit ?? false;
    this.#prefix = address === "" ? "" : `${address}.`;
    this.#onChange = options.onChange;
  }

  command(
    name: string
  ): RegisteredCommand | undefined {
    return this.#commands.get(name.toLowerCase())?.command;
  }

  variable(
    name: string
  ): RegisteredVariable | undefined {
    return this.#variables.get(name.toLowerCase());
  }

  commands(): IterableIterator<RegisteredCommand> {
    this.#commandList ??= Array.from(
      this.#commands.values(),
      (slot) => slot.command
    );

    return this.#commandList.values();
  }

  variables(): IterableIterator<RegisteredVariable> {
    return this.#variables.values();
  }

  [Symbol.iterator](): IterableIterator<RegisteredMember> {
    this.#memberList ??= [
      ...this.commands(),
      ...this.#variables.values()
    ];

    return this.#memberList.values();
  }

  registerCommand<const TArgs extends readonly ArgDef[] = readonly []>(
    name: string,
    def: CommandDef<TArgs>
  ): RegistrationHandle {
    assertIdentifier(name);
    const address = this.#prefix + name;
    const erased: CommandDef = def;
    const args = erased.args ?? [];
    assertArgs(address, args);

    const key = name.toLowerCase();
    const lifetime = new CommandLifetime();
    const slot: CommandSlot = {
      command: {
        kind: "command",
        name,
        address,
        description: def.description,
        namespace: this,
        def: {
          ...erased,
          args
        },
        get signal(): AbortSignal {
          return lifetime.signal;
        }
      },
      lifetime
    };
    this.#commands.get(key)?.lifetime.end();
    this.#commands.set(key, slot);
    this.#changed();

    return {
      unregister: () => {
        if (this.#commands.get(key) !== slot) {
          return;
        }
        this.#commands.delete(key);
        lifetime.end();
        this.#changed();
      }
    };
  }

  registerVariable<const TValue extends string>(
    name: string,
    def: VariableDef<TValue>
  ): RegistrationHandle {
    assertIdentifier(name);
    const address = this.#prefix + name;
    assertVariableDef(address, def);

    const key = name.toLowerCase();
    const entry: RegisteredVariable = {
      kind: "variable",
      name,
      address,
      description: def.description,
      namespace: this,
      def
    };
    this.#variables.set(key, entry);
    this.#changed();

    return {
      unregister: () => {
        if (this.#variables.get(key) !== entry) {
          return;
        }
        this.#variables.delete(key);
        this.#changed();
      }
    };
  }

  clear(): void {
    for (const slot of this.#commands.values()) {
      slot.lifetime.end();
    }
    this.#commands.clear();
    this.#variables.clear();
    this.#forgetLists();
  }

  #changed(): void {
    this.#forgetLists();
    this.#onChange();
  }

  #forgetLists(): void {
    this.#commandList = null;
    this.#memberList = null;
  }
}
