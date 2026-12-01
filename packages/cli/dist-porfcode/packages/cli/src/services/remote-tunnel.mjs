import * as RemoteTunnel from "./remote-tunnel.mjs";
import { EOL } from 'os';
import { fnUntraced, promise, gen, provide, timeoutOrElse, fail, scoped, ensuring, sync, tapError, void as void_, logWarning, retry, catchCause, failCause, logError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { min, exponential, spaced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { hasInterruptsOnly } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const run = fnUntraced(function* (input) {
  const { OpenTunnelClient, OpenTunnelAttachError } = yield* promise(() => import('../../../../node_modules/.bun/@opentunnel_client@0.6.1_324258a92c0c1213/node_modules/@opentunnel/client/dist/effect/index.mjs'));
  const fatal = (error) => error._tag === "OpenTunnelClientError" && (error.cause instanceof OpenTunnelAttachError || error.message.startsWith("Certificate issuance failed") || /unsupported proxy scheme|not a valid proxy URL/.test(error.message));
  yield* gen(function* () {
    const client = yield* OpenTunnelClient;
    const connection = yield* client.tunnel.connect({ routes: { [input.route]: input.target } });
    input.onURL(`https://${input.route}.${connection.tunnel.hostname}`);
    yield* connection.closed;
  }).pipe(
    scoped,
    ensuring(sync(() => input.onURL(void 0))),
    tapError(
      (error) => fatal(error) ? void_ : logWarning("remote access tunnel unavailable; retrying", { cause: error })
    ),
    retry({
      while: (error) => !fatal(error),
      schedule: min([exponential("1 second"), spaced("30 seconds")])
    }),
    provide(OpenTunnelClient.layer()),
    catchCause(
      (cause) => hasInterruptsOnly(cause) ? failCause(cause) : logError("remote access tunnel stopped; run `opencode service set remote true` to retry", { cause })
    )
  );
});
const ensure = fnUntraced(function* () {
  const { OpenTunnelClient } = yield* promise(() => import('../../../../node_modules/.bun/@opentunnel_client@0.6.1_324258a92c0c1213/node_modules/@opentunnel/client/dist/effect/index.mjs'));
  return yield* gen(function* () {
    const client = yield* OpenTunnelClient;
    if ((yield* client.tunnel.get()) === void 0)
      process.stderr.write("Setting up remote access; this can take a minute..." + EOL);
    return (yield* client.tunnel.ensure()).hostname;
  }).pipe(
    provide(OpenTunnelClient.layer()),
    timeoutOrElse({
      duration: "5 minutes",
      orElse: () => fail(new Error("Timed out creating the remote access tunnel; run the command again to resume"))
    })
  );
});
const hostname = fnUntraced(function* (route) {
  const { OpenTunnelStorage } = yield* promise(() => import('../../../../node_modules/.bun/@opentunnel_client@0.6.1_324258a92c0c1213/node_modules/@opentunnel/client/dist/effect/index.mjs'));
  const identity = yield* OpenTunnelStorage.xdg().load("default");
  return identity === void 0 ? void 0 : `${route}.${identity.hostname}`;
});

export { ensure, hostname, run };
