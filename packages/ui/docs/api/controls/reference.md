# `jolly-reference`

Shows which item a property points at, such as an asset, with browse and clear
buttons. It implements the [shared field API](../field/shared-field-api.md).

It opens no picker itself: open yours on `jolly-browse` and write the key back.

```ts
const field = document.querySelector("jolly-reference");
field.addEventListener("jolly-browse", async(event) => {
  const picked = await pickAsset(event.detail.value);
  if (picked !== null) {
    field.value = picked.id;
    field.text = picked.name;
  }
});
```

```ts
interface Reference {
  value: string | null | typeof Mixed; // the key, default null
  text: string; // name shown for the key, default the key
  placeholder: string; // default "<empty>"
}

interface ReferenceEvents {
  "jolly-change": { value: string | null; }; // clear or revert
  "jolly-browse": { value: string | null; };
  "jolly-open": { value: string; }; // double-click or Alt+Enter
}
```
