// Import Node.js Dependencies
import { after } from "node:test";

// Import Third-party Dependencies
import {
  NotificationQueue,
  type Notifier
} from "@jolly-pixel/ui";

// CONSTANTS
const kQueues: NotificationQueue[] = [];

after(() => {
  for (const queue of kQueues) {
    queue.dispose();
  }
});

export function notificationQueue(): NotificationQueue {
  const queue = new NotificationQueue();
  kQueues.push(queue);

  return queue;
}

export function readChips(
  notifications: NotificationQueue
): string[] {
  return notifications.entries.map(({ tone, title, message }) => (
    message === "" ? `${tone} ${title}` : `${tone} ${title}: ${message}`
  ));
}

export function recordErrors(
  notifications: Notifier,
  errors: string[]
): Notifier {
  return {
    notify: (init) => {
      if (init.tone === "error") {
        errors.push(init.title);
      }

      return notifications.notify(init);
    }
  };
}
