// Import Third-party Dependencies
import {
  ALL_COLLISION_GROUPS,
  collisionMask,
  type CollisionGroups
} from "@jolly-pixel/physics";

export function interactionGroups(
  groups: CollisionGroups
): number {
  return (
    (collisionMask(groups.memberships) << 16) |
    collisionMask(groups.filter)
  ) >>> 0;
}

export function queryGroups(
  filter: number = ALL_COLLISION_GROUPS
): number {
  return interactionGroups({
    memberships: ALL_COLLISION_GROUPS,
    filter
  });
}
