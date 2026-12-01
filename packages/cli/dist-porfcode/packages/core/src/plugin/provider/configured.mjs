import { Service as Service$1 } from '../../config.mjs';
import { Service } from '../../provider.mjs';
import { fn, serviceOption } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSome } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { mergeOverlay } from '../../aisdk-native.mjs';

const configuredSettings = fn("ProviderPlugin.configuredSettings")(function* (id) {
  const providers = yield* Service;
  const current = (yield* providers.get(id))?.settings;
  const service = yield* serviceOption(Service$1);
  const entries = isSome(service) ? yield* service.value.entries() : [];
  return foldSettings(entries, id, current);
});
function foldSettings(entries, id, initial) {
  return entries.filter((entry) => entry.type === "document").reduce((settings, entry) => mergeOverlay(settings, entry.info.providers?.[id]?.settings), initial);
}

export { configuredSettings, foldSettings };
