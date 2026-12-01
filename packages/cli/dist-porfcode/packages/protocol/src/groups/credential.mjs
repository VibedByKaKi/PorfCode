import { Entry, CreateInput, ID } from '../../../schema/src/credential.mjs';
import { ConflictError, InvalidRequestError } from '../errors.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, post, patch, delete as del } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Struct, Array as ArraySchema, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const CredentialGroup = make("server.credential").add(
  get("credential.list", "/api/credential", {
    success: Struct({ data: ArraySchema(Entry) })
  }).annotateMerge(
    annotations({
      identifier: "credential.list",
      summary: "List credentials",
      description: "List every stored integration credential, including its secret value."
    })
  )
).add(
  post("credential.create", "/api/credential", {
    payload: CreateInput,
    success: Struct({ data: Entry }),
    error: [ConflictError, InvalidRequestError]
  }).annotateMerge(
    annotations({
      identifier: "credential.create",
      summary: "Create credential",
      description: "Store an integration credential. It becomes the integration's active credential unless activate is false and the integration already has one. Fails with a conflict when the requested ID already exists, and with an invalid request when an `integration.connect` policy denies the integration."
    })
  )
).add(
  patch("credential.update", "/api/credential/:credentialID", {
    params: { credentialID: ID },
    payload: Struct({ label: String }),
    success: NoContent
  }).annotateMerge(
    annotations({
      identifier: "credential.update",
      summary: "Update credential",
      description: "Update a stored credential label."
    })
  )
).annotateMerge(annotations({ title: "credential" })).add(
  post("credential.activate", "/api/credential/:credentialID/activate", {
    params: { credentialID: ID },
    success: NoContent
  }).annotateMerge(
    annotations({
      identifier: "credential.activate",
      summary: "Activate credential",
      description: "Activate a stored integration credential."
    })
  )
).add(
  del("credential.remove", "/api/credential/:credentialID", {
    params: { credentialID: ID },
    success: NoContent
  }).annotateMerge(
    annotations({
      identifier: "credential.remove",
      summary: "Remove credential",
      description: "Remove a stored integration credential."
    })
  )
);

export { CredentialGroup };
