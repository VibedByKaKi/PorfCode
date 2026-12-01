import * as RpcClientRuntime from "./rpc.mjs";
import { read, readError, eventType, event } from '../rpc-runtime.mjs';
import { gen, catch as catch_, suspend, interrupt, raceFirst, andThen, callback, void as void_, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { fail, filter, mapEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

function make(call, subscribe) {
  return (definition) => {
    const methods = Object.fromEntries(
      Object.entries(definition.methods).map(([name, method]) => [
        name,
        (input, options) => {
          const result = gen(function* () {
            const response = yield* call(
              {
                rpcID: definition.id,
                method: name,
                input,
                location: options?.location
              },
              options
            );
            return yield* read(method.output, response.output);
          }).pipe(catch_((error) => readError(method, error)));
          const signal = options?.signal;
          if (!signal) return result;
          return suspend(
            () => signal.aborted ? interrupt : raceFirst(result, andThen(aborted(signal), interrupt))
          );
        }
      ])
    );
    return Object.assign(methods, {
      events: {
        subscribe: (name) => {
          const type = eventType(definition, name);
          if (!Object.hasOwn(definition.events, name)) return fail(new Error(`Unknown RPC event: ${type}`));
          const schema = definition.events[name];
          return subscribe().pipe(
            filter((event) => event.type === type),
            mapEffect((event$1) => event(definition, name, schema, event$1))
          );
        }
      }
    });
  };
}
function aborted(signal) {
  return callback((resume) => {
    if (signal.aborted) return resume(void_);
    const abort = () => resume(void_);
    signal.addEventListener("abort", abort, { once: true });
    return sync(() => signal.removeEventListener("abort", abort));
  });
}

export { aborted, make };
