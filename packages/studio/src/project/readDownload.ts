// Import Third-party Dependencies
import { AttachmentDisposition } from "@jolly-pixel/server";

// Import Internal Dependencies
import { FileDownload } from "../browser/FileDownload.ts";
import { DownloadStoppedError } from "./errors/DownloadStoppedError.ts";

// CONSTANTS
export const PROJECT_DOWNLOAD_LABELS: DownloadLabels = {
  fallbackFileName: "project.zip",
  stopped: "The download stopped before its end."
};

export interface DownloadLabels {
  readonly fallbackFileName: string;
  readonly stopped: string;
}

export async function readDownload(
  response: Response,
  labels: DownloadLabels
): Promise<FileDownload> {
  const disposition = AttachmentDisposition.parse(
    response.headers.get("content-disposition")
  );
  const blob = await response.blob().catch((error: unknown) => {
    throw new DownloadStoppedError(labels.stopped, { cause: error });
  });

  return new FileDownload(
    blob,
    disposition?.fileName ?? labels.fallbackFileName
  );
}
