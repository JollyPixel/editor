// Import Third-party Dependencies
import type {
  Actor,
  ActorComponent,
  Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { AudioListenerComponent } from "./AudioListenerComponent.ts";

export class AudioListenerDefinition implements Systems.ComponentDefinition<
  Systems.JSONObject,
  AudioListenerComponent<any>
> {
  readonly type = "AudioListener";
  readonly className = "AudioListenerComponent";

  parse(): Systems.JSONObject {
    return {};
  }

  create(
    actor: Actor<any>
  ): AudioListenerComponent<any> {
    return actor.addComponentAndGet(AudioListenerComponent);
  }

  owns(
    component: ActorComponent<any>
  ): component is AudioListenerComponent<any> {
    return component.constructor === AudioListenerComponent;
  }

  capture(): Systems.JSONObject {
    return {};
  }
}
