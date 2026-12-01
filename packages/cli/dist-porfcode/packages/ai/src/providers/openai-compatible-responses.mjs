import { route } from '../protocols/openai-compatible-responses.mjs';
import { bearer } from '../route/auth-options.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { toConfig } from './settings.mjs';

const id = ProviderID.make("openai-compatible");
const routes = [route];
const configure = (input) => {
  const provider2 = input.provider ?? "openai-compatible";
  const { provider: _, baseURL, apiKey: _apiKey, auth: _auth, ...rest } = input;
  const route$1 = route.with({
    ...rest,
    provider: provider2,
    endpoint: { baseURL },
    auth: bearer(input, [])
  });
  return {
    id: ProviderID.make(provider2),
    model: (modelID) => route$1.model({ id: modelID }),
    configure
  };
};
const provider = {
  id,
  configure
};
const model = (modelID, { provider: provider2, ...settings }) => configure({ ...toConfig(settings), provider: provider2 }).model(modelID);

export { configure, id, model, provider, routes };
