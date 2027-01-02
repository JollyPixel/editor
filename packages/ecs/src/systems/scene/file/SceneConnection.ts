// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  BindingTarget,
  type BindingResolver,
  type BindingScope
} from "./BindingTarget.ts";
import type { InstanceScope } from "./InstanceScope.ts";
import type {
  SceneActorAction,
  SceneConnectionBodyFile,
  SceneGameSignalFile
} from "./SceneFile.ts";

export type SceneConnectionSource =
  | { readonly kind: "signal"; readonly name: string; }
  | { readonly kind: "game"; readonly signal: Readonly<SceneGameSignalFile>; };

export type SceneConnectionEffect =
  | { readonly kind: "method"; readonly target: string; readonly method: string; }
  | { readonly kind: "action"; readonly actor: string; readonly action: SceneActorAction; }
  | { readonly kind: "emit"; readonly signal: Readonly<SceneGameSignalFile>; };

export class SceneConnection<
  TFile extends Readonly<SceneConnectionBodyFile> = SceneConnectionBodyFile
> {
  static from<TFile extends Readonly<SceneConnectionBodyFile>>(
    file: TFile
  ): SceneConnection<TFile> {
    return new SceneConnection(file);
  }

  static #source(
    file: Readonly<SceneConnectionBodyFile>
  ): SceneConnectionSource {
    return "on" in file ?
      {
        kind: "game",
        signal: file.on
      } :
      {
        kind: "signal",
        name: file.signal
      };
  }

  static #effect(
    file: Readonly<SceneConnectionBodyFile>
  ): SceneConnectionEffect {
    if ("emit" in file) {
      return {
        kind: "emit",
        signal: file.emit
      };
    }

    return "target" in file ?
      {
        kind: "method",
        target: file.target,
        method: file.method
      } :
      {
        kind: "action",
        actor: file.actor,
        action: file.action
      };
  }

  readonly source: SceneConnectionSource;
  readonly effect: SceneConnectionEffect;
  readonly once: boolean;
  readonly #file: TFile;

  constructor(
    file: TFile
  ) {
    this.source = SceneConnection.#source(file);
    this.effect = SceneConnection.#effect(file);
    this.once = file.once ?? false;
    this.#file = file;
  }

  get gameSignal(): Readonly<SceneGameSignalFile> | null {
    if (this.source.kind === "game") {
      return this.source.signal;
    }

    return this.effect.kind === "emit" ? this.effect.signal : null;
  }

  get receiver(): BindingTarget | null {
    switch (this.effect.kind) {
      case "method":
        return new BindingTarget("component", this.effect.target);
      case "action":
        return new BindingTarget("actor", this.effect.actor);
      default:
        return null;
    }
  }

  within(
    scope: BindingScope
  ): SceneConnection<TFile> {
    const { receiver } = this;

    return receiver === null ? this : this.#withReceiver(receiver.within(scope));
  }

  retarget(
    resolve: BindingResolver
  ): SceneConnection<TFile> | null {
    const { receiver } = this;
    if (receiver === null) {
      return this;
    }
    const target = resolve(receiver);

    return target === null ? null : this.#withReceiver(target);
  }

  toSource(
    scope: InstanceScope
  ): SceneConnection<TFile> | null {
    return this.retarget((receiver) => scope.toSource(receiver));
  }

  mapScript(
    map: (script: Readonly<AssetReferenceData>) => AssetReferenceData
  ): SceneConnection<TFile> {
    const { gameSignal } = this;
    if (gameSignal === null) {
      return this;
    }
    const mapped = {
      ...gameSignal,
      script: map(gameSignal.script)
    };

    return new SceneConnection({
      ...this.#file,
      ...this.source.kind === "game" ? { on: mapped } : { emit: mapped }
    });
  }

  toFile(): TFile {
    return { ...this.#file };
  }

  #withReceiver(
    receiver: BindingTarget
  ): SceneConnection<TFile> {
    return new SceneConnection({
      ...this.#file,
      ...receiver.kind === "component" ? { target: receiver.id } : { actor: receiver.id }
    });
  }
}
