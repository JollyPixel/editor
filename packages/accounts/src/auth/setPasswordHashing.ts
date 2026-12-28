// Import Third-party Dependencies
import {
  setPasswordHashing as setServerHashing,
  type PasswordHashing
} from "@jolly-pixel/network/node";

// Import Internal Dependencies
import { setPrehashing } from "../client/prehashPassword.ts";

export function setPasswordHashing(
  strength: PasswordHashing
): void {
  setServerHashing(strength);
  setPrehashing(strength);
}
