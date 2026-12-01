import * as Baseten from "./baseten.mjs";
import { framing, protocol } from '../protocols/openai-chat.mjs';
import { SystemOne } from '../protocols/system-one.mjs';
import { Route } from '../route/client.mjs';
import { make, protocol as protocol$1 } from '../route/decision.mjs';
import { path } from '../route/endpoint.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearerRouteDefaults, toConfig } from './settings.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const id = ProviderID.make("baseten");
const baseURL = "https://inference.baseten.co/v1";
const route = Route.make({
  id: "baseten-chat",
  provider: id,
  providerMetadataKey: "baseten",
  protocol: protocol,
  endpoint: path("/chat/completions", { baseURL }),
  framing: framing
});
const routes = [route];
const decisionProtocol = protocol$1({
  ...SystemOne.protocol,
  id: "baseten-system-one",
  body: {
    from: (request) => SystemOne.encodeBody(request, "state.messages").pipe(
      map((body) => ({ ...body, model: request.model.id }))
    )
  }
});
const configure = (input = {}) => {
  const options = bearerRouteDefaults(input, "BASETEN_API_KEY", baseURL);
  const configured = route.with(options);
  const decisionRoute = make({
    id: decisionProtocol.id,
    provider: id,
    providerMetadataKey: "baseten",
    protocol: decisionProtocol,
    endpoint: path("/systemone", { baseURL: options.endpoint.baseURL }),
    auth: options.auth,
    ...mergeTransport(input)
  });
  const decision2 = (modelID, providerOptions) => decisionRoute.model({ id: modelID, providerOptions });
  return {
    id,
    model: (modelID) => configured.model({ id: modelID }),
    decision: decision2,
    configure
  };
};
const provider = configure();
const decision = provider.decision;
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);
const decisionModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).decision(modelID, input.providerOptions);
};

export { baseten as Baseten, configure, decision, decisionModel, id, model, provider, route, routes };
