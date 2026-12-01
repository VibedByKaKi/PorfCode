import * as RpcRuntime from "./rpc-runtime.mjs";
import { RpcError, RpcInternalError } from '../../protocol/src/errors.mjs';
import { isSchema, decodeUnknownEffect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { succeed, fail, catch as catch_, die, flatMap, fn } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

function read(schema, value) {
  return isSchema(schema) ? decodeUnknownEffect(schema)(value) : succeed(value);
}
function readError(method, error) {
  if (!(error instanceof RpcError) && !(error instanceof RpcInternalError)) return fail(error);
  if (!method.errors || !Object.hasOwn(method.errors, error.type)) {
    return fail(
      error.data === void 0 ? { type: error.type, message: error.message } : { type: error.type, message: error.message, data: error.data }
    );
  }
  return read(method.errors[error.type], error.data).pipe(
    catch_((cause) => die(cause)),
    flatMap(
      (data) => fail(
        data === void 0 ? { type: error.type, message: error.message } : { type: error.type, message: error.message, data }
      )
    )
  );
}
const event = fn("Client.Rpc.event")(function* (definition, name, schema, event2) {
  const data = yield* read(schema.schema, event2.data);
  return {
    ...event2,
    type: eventType(definition, name),
    data
  };
});
function eventType(definition, name) {
  return `rpc.${definition.id}.${name}`;
}

export { event, eventType, read, readError };
