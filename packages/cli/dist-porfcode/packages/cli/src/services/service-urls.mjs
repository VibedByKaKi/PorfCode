import { fnUntraced, tryPromise } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

function parseServerURL(value) {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash)
    throw new Error("Invalid server URL");
  return url.href.replace(/\/+$/, "");
}
const serverURLs = fnUntraced(function* (client, url) {
  if (isSome(url)) return [url.value];
  return (yield* tryPromise(() => client.server.info())).urls;
});
function isLoopback(hostname) {
  return hostname === "localhost" || hostname.endsWith(".localhost") || hostname.startsWith("127.") || hostname === "[::1]";
}

export { isLoopback, parseServerURL, serverURLs };
