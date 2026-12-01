import { Info, Type } from '../../../schema/src/model.mjs';
import { response } from '../../../schema/src/location.mjs';
import { ServiceUnavailableError } from '../errors.mjs';
import { locationQueryOpenApi, LocationQuery } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema, UndefinedOr, Struct, optional, ArrayEnsure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const ListQuery = Struct({
  ...LocationQuery.fields,
  types: optional(ArrayEnsure(Type)).annotate({
    description: "Only list models of these types. Defaults to chat, the only type offered for sessions."
  })
});
const ModelGroup = make("server.model").add(
  get("model.list", "/api/model", {
    query: ListQuery,
    success: response(ArraySchema(Info)),
    error: ServiceUnavailableError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "model.list",
      summary: "List models",
      description: "Retrieve the current snapshot of available models of the requested types, chat by default, ordered by release date within each type. The snapshot may precede initial plugin settlement."
    })
  )
).add(
  get("model.default", "/api/model/default", {
    query: LocationQuery,
    success: response(UndefinedOr(Info)),
    error: ServiceUnavailableError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "model.default",
      summary: "Get default model",
      description: "Retrieve the model used when a session has no explicit model selection."
    })
  )
).annotateMerge(
  annotations({
    title: "model",
    description: "Experimental model routes."
  })
);

export { ModelGroup };
