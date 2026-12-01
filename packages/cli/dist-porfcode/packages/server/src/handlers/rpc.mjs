import { Service } from '../../../core/src/rpc.mjs';
import { RpcInternalError, RpcError } from '../../../protocol/src/errors.mjs';
import { Api } from '../api.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, mapError, catchDefect, logError, andThen, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const RpcHandler = group(
  Api,
  "server.rpc",
  (handlers) => handlers.handle(
    "rpc.call",
    ({ params, payload }) => gen(function* () {
      const rpc = yield* Service;
      const output = yield* rpc.call(params.rpcID, params.method, payload.input);
      return output === void 0 ? {} : { output };
    }).pipe(
      mapError(
        (error) => error.type === "rpc.invalid_output" || error.type === "rpc.internal" ? new RpcInternalError({ type: error.type, message: error.message }) : new RpcError({
          type: error.type,
          message: error.message,
          ...error.data === void 0 ? {} : { data: error.data }
        })
      ),
      // Defects outside handler execution are still logged, never echoed to the client.
      catchDefect(
        (defect) => logError("rpc call failed", { rpc: params.rpcID, method: params.method, defect }).pipe(
          andThen(fail(new RpcInternalError({ type: "rpc.internal", message: "RPC call failed" })))
        )
      )
    )
  )
);

export { RpcHandler };
