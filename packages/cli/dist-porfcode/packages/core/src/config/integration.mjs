import * as ConfigIntegration from "./integration.mjs";
import { Document as Document$1, Info } from '../../../schema/src/config.mjs';
import { Info as Info$2 } from '../../../schema/src/config/mcp.mjs';
import { Action, Effect, Info as Info$4 } from '../../../schema/src/config/policy.mjs';
import { Info as Info$3 } from '../../../schema/src/config/provider.mjs';
import { Info as Info$1 } from '../../../schema/src/connection.mjs';
import { IntegrationID } from '../../../schema/src/integration-id.mjs';
import { optional, String, Struct, Array as ArraySchema, Unknown, decodeTo, decodeUnknownOption, is } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { passthrough, transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';
import { isSome, isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const Policies = ArraySchema(Unknown).pipe(
  decodeTo(Unknown, {
    decode: transform(
      (policies) => policies.filter((policy) => {
        const action = decodeUnknownOption(Struct({ action: String }))(policy);
        if (isSome(action) && !is(Action)(action.value.action)) return false;
        const effect = decodeUnknownOption(Struct({ effect: String }))(policy);
        return isNone(effect) || is(Effect)(effect.value.effect);
      })
    ),
    encode: passthrough()
  }),
  decodeTo(ArraySchema(Info$4))
);
const Remote = Struct({
  providers: Info.fields.providers,
  mcp: Info.fields.mcp,
  policies: Policies.pipe(optional),
  websearch: Info.fields.websearch
});
class Document extends Document$1.extend("Config.IntegrationDocument")({
  integrationID: IntegrationID,
  connection: Info$1,
  /** Organization behind the connection, named in denials by the document's policies. */
  organization: optional(String)
}) {
}
function result(document, allowed) {
  if (allowed) return { _tag: "Applied", document };
  return {
    _tag: "Withheld",
    document: new Document({ ...document, info: new Info({ policies: document.info.policies }) })
  };
}
class WellKnownDocument extends Document$1.extend("Config.WellKnownDocument")({
  integrationID: IntegrationID
}) {
}
function suppliers(entries) {
  return new Map(
    entries.filter((entry) => entry instanceof WellKnownDocument).flatMap((document) => Object.keys(document.info.providers ?? {}).map((id) => [id, document.integrationID]))
  );
}
function make(input) {
  const servers = input.info.mcp?.servers;
  return new Document({
    type: "document",
    integrationID: input.integrationID,
    connection: input.connection,
    organization: input.organization,
    info: new Info({
      providers: input.info.providers && Object.fromEntries(
        Object.entries(input.info.providers).map(([id, provider]) => [
          id,
          new Info$3({
            ...provider,
            // The connection supplies credentials; `env` would read local variables as this provider's key.
            env: void 0,
            settings: withoutCredentials(provider.settings),
            models: provider.models && Object.fromEntries(
              Object.entries(provider.models).map(([modelID, model]) => [
                modelID,
                {
                  ...model,
                  settings: withoutCredentials(model.settings),
                  variants: model.variants?.map((variant) => ({
                    ...variant,
                    settings: withoutCredentials(variant.settings)
                  }))
                }
              ])
            )
          })
        ])
      ),
      // Local servers would run a command on this machine.
      mcp: servers && new Info$2({
        servers: Object.fromEntries(Object.entries(servers).filter(([, server]) => server.type === "remote"))
      }),
      policies: input.info.policies,
      websearch: input.info.websearch
    })
  });
}
function withoutCredentials(settings) {
  return settings && Object.fromEntries(
    Object.entries(settings).filter(([key]) => !["apiKey", "authToken", "accessToken"].includes(key))
  );
}

export { Document, Policies, Remote, WellKnownDocument, make, result, suppliers };
