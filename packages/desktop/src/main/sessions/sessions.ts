// Import Third-party Dependencies
import { session } from "electron";

// Import Internal Dependencies
import { cookieDetails } from "./cookieDetails.ts";
import {
  LOCAL_PARTITION,
  remotePartition
} from "./partitions.ts";

export function signInLocally(
  url: URL,
  setCookie: string
): Promise<void> {
  return session.fromPartition(LOCAL_PARTITION)
    .cookies.set(cookieDetails(url, setCookie));
}

export async function forgetRemote(
  origin: string
): Promise<void> {
  const remote = session.fromPartition(remotePartition(origin));
  await remote.clearStorageData();
  await remote.clearCache();
}
