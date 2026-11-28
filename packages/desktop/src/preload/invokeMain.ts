// Import Third-party Dependencies
import { ipcRenderer } from "electron";
import { errorMessage } from "@jolly-pixel/utils";

// CONSTANTS
const kRemotePrefix = /^Error invoking remote method '[^']+': (?:\w*Error: )?/;

export async function invokeMain<TAnswer>(
  channel: string,
  ...args: unknown[]
): Promise<TAnswer> {
  try {
    return await ipcRenderer.invoke(channel, ...args);
  }
  catch (error) {
    throw new Error(
      errorMessage(error).replace(kRemotePrefix, ""),
      { cause: error }
    );
  }
}
