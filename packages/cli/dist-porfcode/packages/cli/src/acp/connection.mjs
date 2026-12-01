import * as ACPConnection from "./connection.mjs";
import { methods } from '../../../../node_modules/.bun/@agentclientprotocol_sdk@1.6.0_969a6d035afea0f4/node_modules/@agentclientprotocol/sdk/dist/acp.mjs';
import { RequestError } from '../../../../node_modules/.bun/@agentclientprotocol_sdk@1.6.0_969a6d035afea0f4/node_modules/@agentclientprotocol/sdk/dist/jsonrpc.mjs';
import { doneUnsafe, await as _await, makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { void as void_, interrupt, tryPromise, catch as catch_, fail, die } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Reference } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const Responded = Reference("@opencode/cli/acp/Connection/Responded", {
  defaultValue: () => void_
});
function make(app, stream) {
  const responses = /* @__PURE__ */ new Map();
  const writer = stream.writable.getWriter();
  const agent = app.connect({
    readable: stream.readable,
    writable: new WritableStream({
      write: async (message) => {
        await writer.write(message);
        if ("method" in message) return;
        const responded = responses.get(message.id);
        if (!responded) return;
        responses.delete(message.id);
        doneUnsafe(responded, "result" in message ? void_ : interrupt);
      },
      close: () => writer.close(),
      abort: (reason) => writer.abort(reason)
    })
  });
  return {
    agent,
    connection: {
      sessionUpdate: (params) => promise(() => agent.client.notify(methods.client.session.update, params)),
      requestPermission: (params) => promise(
        (signal) => agent.client.request(methods.client.session.requestPermission, params, { cancellationSignal: signal })
      ),
      extNotification: (method, params) => promise(() => agent.client.notify(method, params)),
      createElicitation: (params) => promise(
        (signal) => agent.client.request(methods.client.elicitation.create, params, { cancellationSignal: signal })
      ),
      responded: (requestId) => {
        const responded = makeUnsafe();
        responses.set(requestId, responded);
        return _await(responded);
      }
    }
  };
}
function promise(evaluate) {
  return tryPromise({ try: evaluate, catch: (cause) => cause }).pipe(
    catch_((cause) => cause instanceof RequestError ? fail(cause) : die(cause))
  );
}

export { Responded, make };
