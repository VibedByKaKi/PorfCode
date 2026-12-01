import * as Mistral from "./mistral.mjs";
import { route as route$1, DEFAULT_BASE_URL } from '../protocols/mistral-chat.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearerRouteDefaults, toConfig } from './settings.mjs';

const id = ProviderID.make("mistral");
const route = route$1;
const routes = [route];
const configure = (input = {}) => {
  const configured = route.with(bearerRouteDefaults(input, "MISTRAL_API_KEY", DEFAULT_BASE_URL));
  return {
    id,
    model: (modelID) => configured.model({ id: modelID }),
    configure
  };
};
const provider = configure();
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);

export { mistral as Mistral, configure, id, model, provider, route, routes };
