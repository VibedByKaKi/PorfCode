import { optional } from '../../../schema/src/schema.mjs';
import { RpcError, RpcInternalError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { post } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { String, Struct, optionalKey, Unknown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const RpcInput = Struct({ input: optional(Unknown) }).annotate({ identifier: "Rpc.Input" });
const RpcOutput = Struct({ output: optionalKey(Unknown) }).annotate({
  identifier: "Rpc.Output"
});
const RpcGroup = make("server.rpc").add(
  post("rpc.call", "/api/rpc/:rpcID/:method", {
    params: { rpcID: String, method: String },
    query: LocationQuery,
    payload: RpcInput,
    success: RpcOutput,
    error: [RpcError, RpcInternalError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "rpc.call",
      summary: "Call a plugin RPC",
      description: "Dispatch a method to the currently registered RPC at the requested location."
    })
  )
).annotateMerge(annotations({ title: "rpc", description: "Plugin RPC routes." }));

export { RpcGroup, RpcInput, RpcOutput };
