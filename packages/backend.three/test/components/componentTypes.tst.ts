// Import Third-party Dependencies
import type {
  Actor,
  ActorComponent,
  Behavior,
  ComponentRef,
  ComponentTypes
} from "@jolly-pixel/ecs";
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import {
  type AudioListenerComponent,
  type AudioSourceComponent,
  type AudioZoneComponent,
  type CameraComponent,
  type LightComponent,
  type MeshRenderer,
  ModelRenderer,
  type SpriteRenderer,
  type TextRenderer,
  type UINode,
  type UIRenderer
} from "../../src/index.ts";

declare const actor: Actor;
declare const name: string;

test("every component of the package is registered under its type name", () => {
  expect<ComponentTypes>().type.toBeAssignableTo<{
    ScriptBehavior: Behavior<any>;
    AudioListener: AudioListenerComponent<any>;
    AudioSource: AudioSourceComponent<any>;
    AudioZone: AudioZoneComponent<any>;
    Camera: CameraComponent<any>;
    Light: LightComponent<any>;
    MeshRenderer: MeshRenderer<any>;
    ModelRenderer: ModelRenderer;
    SpriteRenderer: SpriteRenderer;
    TextRenderer: TextRenderer<any>;
    UINode: UINode<any>;
    UIRenderer: UIRenderer<any>;
  }>();
});

test("a registered name infers its component, in lookups and references", () => {
  expect(actor.findComponent("Camera")).type.toBe<CameraComponent<any> | null>();
  expect(actor.componentRef("ModelRenderer", { scope: "scene" })).type.toBe<ComponentRef<ModelRenderer>>();
});

test("a class, another name and an explicit type keep working", () => {
  expect(actor.findComponent(ModelRenderer)).type.toBe<ModelRenderer | null>();
  expect(actor.findComponent<ModelRenderer>("Custom")).type.toBe<ModelRenderer | null>();
  expect(actor.findComponent("Custom")).type.toBe<ActorComponent<any> | null>();
  expect(actor.findComponent(name)).type.toBe<ActorComponent<any> | null>();
});
