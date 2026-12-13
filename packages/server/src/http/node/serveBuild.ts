// Import Third-party Dependencies
import {
  servo,
  type ServoHandler
} from "@openally/servo";

// CONSTANTS
const kHashedAsset = /^assets\/.+-[\w-]{8}\.\w+$/;
const kImmutableCacheControl = "public, max-age=31536000, immutable";

export function serveBuild(
  directory: string,
  prefix = "/"
): ServoHandler {
  return servo(directory, {
    prefix,
    dev: true,
    precompressed: {
      brotli: true,
      gzip: true
    },
    setHeaders: (response, filePath) => {
      if (kHashedAsset.test(filePath)) {
        response.setHeader(
          "Cache-Control",
          kImmutableCacheControl
        );
      }
    }
  });
}
