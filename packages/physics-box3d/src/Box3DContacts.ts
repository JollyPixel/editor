// Import Third-party Dependencies
import { vec3 } from "@jolly-pixel/math";
import {
  reversedTouch,
  type ContactEvent,
  type ContactTouch
} from "@jolly-pixel/physics";
import type {
  Box3DModule,
  Contact,
  ContactTouchEvent,
  ContactsBuffer,
  EventsBuffer,
  Manifold,
  SensorTouchEvent,
  b3ShapeId
} from "box3d.js/inline";

// Import Internal Dependencies
import type { Box3DScene } from "./Box3DScene.ts";
import { fromVec3 } from "./vectors.ts";

export class Box3DContacts {
  #module: Box3DModule;
  #scene: Box3DScene;
  #events: EventsBuffer;
  #contacts: ContactsBuffer;
  #touchEvent: ContactTouchEvent;
  #sensorEvent: SensorTouchEvent;
  #contact: Contact;
  #manifold: Manifold;

  constructor(
    scene: Box3DScene
  ) {
    const { module } = scene;
    this.#module = module;
    this.#scene = scene;
    this.#events = module.createEventsBuffer();
    this.#contacts = module.createContactsBuffer();
    this.#touchEvent = module.createContactTouchEvent();
    this.#sensorEvent = module.createSensorTouchEvent();
    this.#contact = module.createContact();
    this.#manifold = module.createManifold();
  }

  read(): ContactEvent[] {
    const module = this.#module;
    const events = module.getEvents(this.#events, this.#scene.world);
    const collected: ContactEvent[] = [];

    for (let index = 0; index < module.getNumContactBeginEvents(events); index++) {
      const event = module.getContactBeginEventAt(this.#touchEvent, events, index);
      this.#collect(collected, event.shapeIdA, event.shapeIdB, true, this.#touch(event));
    }
    for (let index = 0; index < module.getNumContactEndEvents(events); index++) {
      const event = module.getContactEndEventAt(this.#touchEvent, events, index);
      this.#collect(collected, event.shapeIdA, event.shapeIdB, false, null);
    }
    for (let index = 0; index < module.getNumSensorBeginEvents(events); index++) {
      const event = module.getSensorBeginEventAt(this.#sensorEvent, events, index);
      this.#collect(collected, event.sensorShapeId, event.visitorShapeId, true, null);
    }
    for (let index = 0; index < module.getNumSensorEndEvents(events); index++) {
      const event = module.getSensorEndEventAt(this.#sensorEvent, events, index);
      this.#collect(collected, event.sensorShapeId, event.visitorShapeId, false, null);
    }

    return collected;
  }

  dispose(): void {
    this.#module.destroyEventsBuffer(this.#events);
    this.#module.destroyContactsBuffer(this.#contacts);
  }

  #collect(
    collected: ContactEvent[],
    firstId: b3ShapeId,
    secondId: b3ShapeId,
    started: boolean,
    touch: ContactTouch | null
  ): void {
    const first = this.#scene.collider(firstId);
    const second = this.#scene.collider(secondId);
    if (
      first === undefined ||
      second === undefined ||
      (first.sensor && second.sensor)
    ) {
      return;
    }

    collected.push({
      started,
      first,
      second,
      touch
    });
  }

  #touch(
    event: ContactTouchEvent
  ): ContactTouch | null {
    const contact = this.#findContact(event);

    return contact === null ? null : this.#readTouch(contact, event.shapeIdA);
  }

  #findContact(
    event: ContactTouchEvent
  ): Contact | null {
    const module = this.#module;
    if (!module.b3Shape_IsValid(event.shapeIdA)) {
      return null;
    }

    const contacts = module.getShapeContactData(this.#contacts, event.shapeIdA);
    for (let index = 0; index < module.getNumContacts(contacts); index++) {
      const contact = module.getContactAt(this.#contact, contacts, index);
      if (
        contact.contactId.index1 === event.contactId.index1 &&
        contact.contactId.generation === event.contactId.generation
      ) {
        return contact;
      }
    }

    return null;
  }

  #readTouch(
    contact: Contact,
    first: b3ShapeId
  ): ContactTouch | null {
    const module = this.#module;
    const flipped = !sameShape(contact.shapeIdA, first);
    const center = module.b3Body_GetWorldCenterOfMass(
      [0, 0, 0],
      module.b3Shape_GetBody(first)
    );

    for (let index = 0; index < contact.manifoldCount; index++) {
      const manifold = module.getManifoldAt(this.#manifold, contact, index);
      if (manifold.pointCount === 0) {
        continue;
      }

      const point = vec3.create();
      for (let pointIndex = 0; pointIndex < manifold.pointCount; pointIndex++) {
        const { anchorA, anchorB } = manifold.points[pointIndex];
        vec3.add(point, point, flipped ? anchorB : anchorA);
      }
      vec3.scale(point, point, 1 / manifold.pointCount);
      const touch = {
        point: fromVec3(vec3.add(point, point, center)),
        normal: fromVec3(manifold.normal)
      };

      return flipped ? reversedTouch(touch) : touch;
    }

    return null;
  }
}

function sameShape(
  first: b3ShapeId,
  second: b3ShapeId
): boolean {
  return first.index1 === second.index1 && first.generation === second.generation;
}
