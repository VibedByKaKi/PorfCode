import { Info, ID, MethodID, Attempt, AttemptID, AttemptStatus, CommandAttempt, CommandAttemptStatus } from '../../../schema/src/integration.mjs';
import { response } from '../../../schema/src/location.mjs';
import { Answer } from '../../../schema/src/form.mjs';
import { IntegrationNotFoundError, InvalidRequestError, IntegrationAttemptNotFoundError, IntegrationMethodNotFoundError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, post, delete as del } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema, Struct, String, optional } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const IntegrationGroup = make("server.integration").add(
  get("integration.list", "/api/integration", {
    query: LocationQuery,
    success: response(ArraySchema(Info))
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "integration.list",
      summary: "List integrations",
      description: "Retrieve available integrations and their authentication methods."
    })
  )
).add(
  get("integration.get", "/api/integration/:integrationID", {
    params: { integrationID: ID },
    query: LocationQuery,
    success: response(Info),
    error: IntegrationNotFoundError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "integration.get",
      summary: "Get integration",
      description: "Retrieve one integration and its authentication methods."
    })
  )
).add(
  post("integration.wellknown.add", "/api/experimental/integration/wellknown", {
    query: LocationQuery,
    payload: Struct({ url: String }),
    success: NoContent,
    error: InvalidRequestError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "experimental.integration.wellknown.add",
      summary: "Add wellknown integration",
      description: "Discover and persist an experimental wellknown integration source."
    })
  )
).add(
  post("integration.connect.key", "/api/integration/:integrationID/connect/key", {
    params: { integrationID: ID },
    query: LocationQuery,
    payload: Struct({
      key: String,
      answer: optional(Answer),
      label: optional(String)
    }),
    success: NoContent,
    error: [IntegrationNotFoundError, InvalidRequestError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "integration.connect.key",
      summary: "Connect with key",
      description: "Run a key authentication method and store the resulting credential."
    })
  )
).add(
  post("integration.connect.external", "/api/integration/:integrationID/connect/external", {
    params: { integrationID: ID },
    query: LocationQuery,
    payload: Struct({
      methodID: MethodID,
      answer: optional(Answer),
      label: optional(String)
    }),
    success: NoContent,
    error: [IntegrationNotFoundError, InvalidRequestError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "integration.connect.external",
      summary: "Connect with external credentials",
      description: "Run an external authentication method and store a reference to its credential source."
    })
  )
).add(
  post("integration.oauth.connect", "/api/integration/:integrationID/connect/oauth", {
    params: { integrationID: ID },
    query: LocationQuery,
    payload: Struct({
      methodID: MethodID,
      answer: optional(Answer),
      label: optional(String)
    }),
    success: response(Attempt),
    error: InvalidRequestError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "integration.oauth.connect",
      summary: "Begin OAuth connection",
      description: "Start an OAuth attempt and return the authorization details."
    })
  )
).add(
  get("integration.oauth.status", "/api/integration/:integrationID/connect/oauth/:attemptID", {
    params: { integrationID: ID, attemptID: AttemptID },
    query: LocationQuery,
    success: response(AttemptStatus),
    error: [IntegrationNotFoundError, IntegrationAttemptNotFoundError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "integration.oauth.status",
      summary: "Get OAuth attempt status",
      description: "Poll the current status of an OAuth attempt."
    })
  )
).add(
  post(
    "integration.oauth.complete",
    "/api/integration/:integrationID/connect/oauth/:attemptID/complete",
    {
      params: { integrationID: ID, attemptID: AttemptID },
      query: LocationQuery,
      payload: Struct({ code: optional(String) }),
      success: NoContent,
      error: [IntegrationNotFoundError, IntegrationAttemptNotFoundError, InvalidRequestError]
    }
  ).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "integration.oauth.complete",
      summary: "Complete OAuth connection",
      description: "Complete a code-based OAuth attempt and store the resulting credential. For an automatic attempt with `paste`, `code` is the redirect URL copied from the browser, and the result arrives through the attempt status."
    })
  )
).add(
  del("integration.oauth.cancel", "/api/integration/:integrationID/connect/oauth/:attemptID", {
    params: { integrationID: ID, attemptID: AttemptID },
    query: LocationQuery,
    success: NoContent
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "integration.oauth.cancel",
      summary: "Cancel OAuth connection",
      description: "Cancel an OAuth attempt and release its resources."
    })
  )
).add(
  post("integration.command.connect", "/api/integration/:integrationID/connect/command", {
    params: { integrationID: ID },
    query: LocationQuery,
    payload: Struct({
      methodID: MethodID,
      label: optional(String)
    }),
    success: response(CommandAttempt),
    error: [IntegrationNotFoundError, IntegrationMethodNotFoundError, InvalidRequestError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "integration.command.connect",
      summary: "Begin command connection",
      description: "Start a command authentication attempt."
    })
  )
).add(
  get("integration.command.status", "/api/integration/:integrationID/connect/command/:attemptID", {
    params: { integrationID: ID, attemptID: AttemptID },
    query: LocationQuery,
    success: response(CommandAttemptStatus),
    error: [IntegrationNotFoundError, IntegrationAttemptNotFoundError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "integration.command.status",
      summary: "Get command attempt status",
      description: "Poll the current status and output of a command authentication attempt."
    })
  )
).add(
  del("integration.command.cancel", "/api/integration/:integrationID/connect/command/:attemptID", {
    params: { integrationID: ID, attemptID: AttemptID },
    query: LocationQuery,
    success: NoContent
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "integration.command.cancel",
      summary: "Cancel command connection",
      description: "Cancel a command authentication attempt and terminate its process."
    })
  )
).annotateMerge(
  annotations({ title: "integration", description: "Integration discovery and authentication routes." })
);

export { IntegrationGroup };
