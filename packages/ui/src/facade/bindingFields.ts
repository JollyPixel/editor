// Import Internal Dependencies
import type {
  BindingChangeHandler,
  BindingOptions,
  FacadeBinding
} from "./Binding.ts";

export type BindingFields<
  TObject extends object,
  TKey extends keyof TObject = keyof TObject
> = {
  [TName in TKey]: BindingOptions<TObject[TName]>;
};

export type BindingGroup<
  TObject extends object,
  TKey extends keyof TObject = keyof TObject
> = {
  readonly [TName in TKey]: FacadeBinding<TObject, TName>;
};

export interface BindingHost {
  addBinding<TObject extends object, TKey extends keyof TObject>(
    object: TObject,
    key: TKey,
    options?: BindingOptions<TObject[TKey]>
  ): FacadeBinding<TObject, TKey>;
}

export function bindFields<TObject extends object, TKey extends keyof TObject>(
  host: BindingHost,
  object: TObject,
  fields: BindingFields<TObject, TKey>,
  onChange?: BindingChangeHandler<TObject[TKey]>
): BindingGroup<TObject, TKey> {
  const bindings = {} as {
    -readonly [TName in TKey]: BindingGroup<TObject, TKey>[TName];
  };
  for (const key of Object.keys(fields) as TKey[]) {
    const binding = host.addBinding(object, key, fields[key]);
    if (onChange !== undefined) {
      binding.on("change", onChange);
    }
    bindings[key] = binding;
  }

  return bindings;
}
