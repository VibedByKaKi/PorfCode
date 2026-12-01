import { make, protocol as protocol$1 } from '../route/decision.mjs';
import { path } from '../route/endpoint.mjs';
import { identity } from '../route/media-protocol.mjs';
import { SystemOne } from './system-one.mjs';
import { flatMap, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, Union, Literal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = "cloudflare-run-decisions";
const NAME = "Cloudflare Run";
const Envelope = Struct({
  result: Union([
    SystemOne.Response,
    Struct({ state: Literal("Completed"), result: SystemOne.Response })
  ])
});
const decodeEnvelope = identity({ id: ID, name: NAME, provider: "cloudflare-workers-ai" }).decodeJson(
  Envelope
);
const protocol = protocol$1({
  id: ID,
  name: NAME,
  inlineMedia: true,
  body: {
    from: (request) => SystemOne.encodeBody(request, "root").pipe(map((input) => ({ model: request.model.id, input })))
  },
  response: {
    decode: (response, context) => decodeEnvelope(response).pipe(
      flatMap(
        (output) => SystemOne.toResponse(
          "answers" in output.value.result ? output.value.result : output.value.result.result,
          context.request,
          context.providerMetadataKey,
          output.invalid
        )
      )
    )
  }
});
const route = make({
  id: ID,
  provider: "cloudflare-workers-ai",
  protocol,
  endpoint: path("")
});
const CloudflareRunDecisions = { route };

export { CloudflareRunDecisions, protocol, route };
