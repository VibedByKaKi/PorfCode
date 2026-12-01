import { gen, fail, void as void_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const collectBoundedResponseBody = (response, maximumBytes, tooLarge) => gen(function* () {
  const contentLength = response.headers["content-length"];
  const parsedSize = contentLength ? Number.parseInt(contentLength, 10) : void 0;
  const declaredSize = parsedSize !== void 0 && Number.isSafeInteger(parsedSize) && parsedSize >= 0 ? parsedSize : void 0;
  if (declaredSize !== void 0 && declaredSize > maximumBytes) return yield* fail(tooLarge());
  let body = Buffer.allocUnsafe(Math.min(maximumBytes, declaredSize || 64 * 1024));
  let size = 0;
  yield* runForEach(response.stream, (chunk) => {
    if (chunk.byteLength === 0) return void_;
    if (size + chunk.byteLength > maximumBytes) return fail(tooLarge());
    if (size + chunk.byteLength > body.byteLength) {
      const grown = Buffer.allocUnsafe(Math.min(maximumBytes, Math.max(size + chunk.byteLength, body.byteLength * 2)));
      body.copy(grown, 0, 0, size);
      body = grown;
    }
    body.set(chunk, size);
    size += chunk.byteLength;
    return void_;
  });
  return body.subarray(0, size);
});

export { collectBoundedResponseBody };
