import * as OauthLoopback from "./loopback.mjs";
import { error, success } from './page.mjs';
import { gen, promise, addFinalizer, sync, catch as catch_, fail, callback, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const pkce = (bytes = 32) => gen(function* () {
  const verifier = Buffer.from(crypto.getRandomValues(new Uint8Array(bytes))).toString("base64url");
  const challenge = Buffer.from(
    yield* promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)))
  ).toString("base64url");
  return { verifier, challenge };
});
const listenLoopback = (options) => gen(function* () {
  const { createServer } = yield* promise(() => import('node:http'));
  const server = createServer(options.handler);
  yield* addFinalizer(
    () => sync(() => {
      server.close();
      if (options.closeConnections) server.closeAllConnections();
    })
  );
  const listen = (port2) => callback((resume) => {
    const onError = (error) => resume(fail(error));
    server.once("error", onError);
    server.listen(port2, options.host ?? "127.0.0.1", () => {
      server.off("error", onError);
      resume(succeed(server.address().port));
    });
  });
  const port = yield* listen(options.port).pipe(
    catch_((error) => {
      if (options.fallbackPort !== void 0) return listen(options.fallbackPort);
      const message = addressInUse(error) ? options.inUse?.(options.port) : void 0;
      return fail(message === void 0 ? error : new Error(message));
    })
  );
  return { port };
});
const answer = (response, provider, error$1) => sync(
  () => response?.writeHead(error$1 ? 400 : 200, { "Content-Type": "text/html" }).end(error$1 ? error(error$1, { provider }) : success({ provider }))
);
const addressInUse = (error) => typeof error === "object" && error !== null && "code" in error && error.code === "EADDRINUSE";

export { answer, listenLoopback, pkce };
