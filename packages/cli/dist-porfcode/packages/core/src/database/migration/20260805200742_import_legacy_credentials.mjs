import { readFile } from 'node:fs/promises';
import path__default from 'node:path';
import { sql } from '../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { Key, OAuth, ID } from '../../../../schema/src/credential.mjs';
import { MethodID } from '../../../../schema/src/integration.mjs';
import { NonNegativeInt } from '../../../../schema/src/schema.mjs';
import { Service } from '../../../../util/src/global.mjs';
import { gen, promise, logWarning } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, fromJsonString, Unknown, Union, Struct, String, optional, Literal, Record } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const LegacyOAuth = Struct({
  type: Literal("oauth"),
  refresh: String,
  access: String,
  expires: NonNegativeInt,
  accountId: optional(String),
  enterpriseUrl: optional(String)
});
const LegacyKey = Struct({
  type: Literal("api"),
  key: String,
  metadata: optional(Record(String, String))
});
const LegacyWellKnown = Struct({
  type: Literal("wellknown"),
  key: String,
  token: String
});
const LegacyValue = Union([LegacyOAuth, LegacyKey, LegacyWellKnown]);
const decodeJson = decodeUnknownOption(fromJsonString(Unknown));
const decodeValue = decodeUnknownOption(LegacyValue);
const wellKnownSourcesKey = "wellknown:sources";
const migration = {
  id: "20260805200742_import_legacy_credentials",
  up(tx) {
    return gen(function* () {
      const global$1 = yield* Service;
      return yield* importLegacyCredentials(tx, path__default.join(global$1.data, "auth.json"));
    });
  }
};
function importLegacyCredentials(tx, filepath) {
  return gen(function* () {
    const content = yield* promise(() => readFile(filepath, "utf8").catch(() => void 0));
    if (content === void 0) return;
    const input = getOrUndefined(decodeJson(content));
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      return yield* logWarning("Skipped legacy credential file that is not a JSON object", { path: filepath });
    }
    const origins = [];
    for (const [id, raw] of Object.entries(input)) {
      const value2 = getOrUndefined(decodeValue(raw));
      if (!value2) continue;
      const integrationID = id.replace(/\/+$/, "");
      if (!integrationID) continue;
      if (value2.type === "wellknown") origins.push(integrationID);
      if (yield* tx.get(sql`SELECT id FROM credential WHERE integration_id = ${integrationID}`)) continue;
      const credential = value2.type === "api" ? Key.make({ type: "key", key: value2.key, metadata: value2.metadata }) : value2.type === "wellknown" ? Key.make({ type: "key", key: value2.token }) : OAuth.make({
        type: "oauth",
        methodID: MethodID.make(methodID(integrationID)),
        refresh: value2.refresh,
        access: value2.access,
        expires: value2.expires,
        metadata: value2.accountId || value2.enterpriseUrl ? {
          ...value2.accountId ? { accountID: value2.accountId } : {},
          ...value2.enterpriseUrl ? { enterpriseUrl: value2.enterpriseUrl } : {}
        } : void 0
      });
      const label = credential.type === "oauth" ? "OAuth" : "API key";
      const now2 = Date.now();
      yield* tx.run(sql`
        INSERT INTO credential (id, integration_id, label, value, time_created, time_updated)
        VALUES (${ID.create()}, ${integrationID}, ${label}, ${JSON.stringify(credential)}, ${now2}, ${now2})
      `);
    }
    if (!origins.length) return;
    const stored = yield* tx.get(sql`SELECT value FROM kv WHERE key = ${wellKnownSourcesKey}`);
    const decoded = stored ? getOrUndefined(decodeJson(stored.value)) : void 0;
    const current = Array.isArray(decoded) ? decoded.filter((item) => typeof item === "string") : [];
    const value = JSON.stringify(Array.from(/* @__PURE__ */ new Set([...current, ...origins])));
    const now = Date.now();
    yield* tx.run(sql`
      INSERT INTO kv (key, value, time_created, time_updated)
      VALUES (${wellKnownSourcesKey}, ${value}, ${now}, ${now})
      ON CONFLICT (key) DO UPDATE SET value = excluded.value, time_updated = excluded.time_updated
    `);
  });
}
function methodID(integrationID) {
  if (integrationID === "openai") return "chatgpt-browser";
  if (["github-copilot", "opencode", "xai"].includes(integrationID)) return "device";
  return "oauth";
}

export { migration as default, importLegacyCredentials };
