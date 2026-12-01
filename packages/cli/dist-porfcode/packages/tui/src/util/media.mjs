import { mediaHashFromUri } from '../../../client/src/promise/media.mjs';

function createMediaCache(api) {
  const bytes = /* @__PURE__ */ new Map();
  const inflight = /* @__PURE__ */ new Map();
  return {
    peek: (uri) => {
      const hash = mediaHashFromUri(uri);
      return hash ? bytes.get(hash) : void 0;
    },
    read: (uri) => {
      const hash = mediaHashFromUri(uri);
      if (!hash) return Promise.reject(new Error(`Not a media ref: ${uri}`));
      const cached = bytes.get(hash);
      if (cached) return Promise.resolve(cached);
      const pending = inflight.get(hash) ?? api().experimental.media.get({ hash }).then((result) => {
        bytes.set(hash, result);
        return result;
      }).finally(() => inflight.delete(hash));
      inflight.set(hash, pending);
      return pending;
    }
  };
}
function isMissingMedia(error) {
  return error instanceof Error && error.name === "FileNotFoundError";
}

export { createMediaCache, isMissingMedia };
