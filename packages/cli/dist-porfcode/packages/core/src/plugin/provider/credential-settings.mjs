import { Service, ID } from '../../credential.mjs';
import { onSwitch } from './refresh.mjs';
import { fnUntraced, orElseSucceed, fn, gen } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const activeCredential = fnUntraced(function* (ctx, integrationID) {
  const connection = yield* ctx.integration.connection.active(integrationID);
  const credential = connection ? yield* ctx.integration.connection.resolve(connection).pipe(orElseSucceed(() => void 0)) : void 0;
  return { connection, credential };
});
const storedCredential = fnUntraced(function* (ctx, integrationID) {
  const credentials = yield* Service;
  const connection = yield* ctx.integration.connection.active(integrationID);
  const stored = connection?.type === "credential" ? yield* credentials.get(ID.make(connection.id)) : void 0;
  return { connection, credential: stored?.value };
});
const credentialSettings = fn("ProviderPlugin.credentialSettings")(function* (ctx, integrationID, select) {
  const load = fn("ProviderPlugin.credentialSettings.load")(function* () {
    const { credential } = yield* storedCredential(ctx, integrationID);
    return credential ? select(credential) : {};
  });
  const current = { settings: yield* load() };
  yield* onSwitch(
    integrationID,
    gen(function* () {
      const next = yield* load();
      if (JSON.stringify(next) === JSON.stringify(current.settings)) return;
      current.settings = next;
      yield* ctx.provider.reload();
    })
  );
  return current;
});
function metadataSettings(metadata, keys) {
  return Object.fromEntries(
    keys.flatMap((key) => typeof metadata?.[key] === "string" && metadata[key] !== "" ? [[key, metadata[key]]] : [])
  );
}

export { activeCredential, credentialSettings, metadataSettings, storedCredential };
