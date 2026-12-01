import * as Provider from "./provider.mjs";
import { ID as ID$1 } from './integration.mjs';
import { ProviderCompatibility } from './model-compatibility.mjs';
import { statics, optional } from './schema.mjs';
import { ephemeral, inventory } from './event.mjs';
import { String, brand, annotate, Literals, Union, Struct, Literal, toTaggedUnion, TemplateLiteral, Number, isPattern, Boolean, Finite, StructWithRest, Record, Any, withConstructorDefault } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const ID = String.pipe(
  brand("Provider.ID"),
  annotate({ identifier: "Provider.ID" }),
  statics((schema) => ({
    opencode: schema.make("opencode"),
    anthropic: schema.make("anthropic"),
    openai: schema.make("openai"),
    google: schema.make("google"),
    googleVertex: schema.make("google-vertex"),
    githubCopilot: schema.make("github-copilot"),
    claudeAgent: schema.make("claude-agent"),
    amazonBedrock: schema.make("amazon-bedrock"),
    azure: schema.make("azure"),
    openrouter: schema.make("openrouter"),
    mistral: schema.make("mistral"),
    gitlab: schema.make("gitlab")
  }))
);
const Updated = ephemeral({ type: "provider.updated", schema: {} });
const Event = { Updated, Definitions: inventory(Updated) };
const Package = String;
const Activation = Literals(["auto", "enabled", "disabled"]);
const Compaction = Union([
  Struct({ type: Literal("summary") }),
  Struct({ type: Literal("native") })
]).pipe(toTaggedUnion("type")).annotate({ identifier: "Provider.Compaction" });
const Transport = Literals(["http", "websocket"]).annotate({ identifier: "Provider.Transport" });
const CacheTTL = TemplateLiteral([Number, Literals(["ms", "s", "m", "h", "d"])]).check(isPattern(/^\d+(ms|s|m|h|d)$/)).annotate({ identifier: "Provider.CacheTTL" });
const CacheWarming = Union([
  Boolean,
  Struct({
    // Settings hold JSON, so durations stay strings here; the warming plugin parses them.
    interval: Union([Literal("auto"), String]).pipe(optional).annotate({ description: `Duration such as "4 minutes", or "auto" (default) for 90% of the model's cache.ttl` }),
    duration: String.pipe(optional).annotate({ description: 'Duration such as "30 minutes"' })
  })
]).annotate({ identifier: "Provider.CacheWarming" });
const Cache = Struct({
  ttl: CacheTTL.pipe(optional),
  warming: CacheWarming.pipe(optional)
}).annotate({ identifier: "Provider.Cache" });
const Encoding = Literals(["zstd", "gzip", "none"]).annotate({ identifier: "Provider.Encoding" });
const Timeout = Union([Finite, Literal(false)]).pipe(optional);
const Tls = Struct({
  cert: String.annotate({ description: "PEM client certificate, usually `{file:/path/to/client.pem}`" }),
  key: String.annotate({ description: "PEM private key, usually `{file:/path/to/client.key}`" }),
  passphrase: String.pipe(optional).annotate({ description: "Passphrase for an encrypted private key" })
}).annotate({ identifier: "Provider.Tls" });
const Settings = StructWithRest(
  Struct({
    timeout: Timeout,
    headerTimeout: Timeout,
    chunkTimeout: Timeout,
    compaction: Compaction.pipe(optional),
    cache: Cache.pipe(optional),
    transport: Transport.pipe(optional),
    encoding: Encoding.pipe(optional),
    tls: Tls.pipe(optional)
  }),
  [Record(String, Any)]
).annotate({ identifier: "Provider.Settings" });
const Overlays = {
  settings: Settings.pipe(optional),
  headers: Record(String, String).pipe(optional),
  body: Record(String, Any).pipe(optional)
};
const Request = Struct({
  settings: Settings.pipe(withConstructorDefault(succeed({}))),
  headers: Record(String, String),
  body: Record(String, Any)
}).annotate({ identifier: "Provider.Request" });
const Info = Struct({
  id: ID,
  canonical: ID.pipe(optional),
  integrationID: ID$1.pipe(optional),
  name: String,
  activation: Activation,
  package: Package,
  /** Inherited by every model of this provider; model compatibility overrides individual fields. */
  compatibility: ProviderCompatibility.pipe(optional),
  ...Overlays
}).annotate({ identifier: "Provider.Info" }).pipe(
  statics(() => ({
    empty: (id) => ({ id, name: id, activation: "auto", package: "" })
  }))
);

export { Activation, Cache, CacheTTL, CacheWarming, Compaction, Encoding, Event, ID, Info, Overlays, Package, Provider, Request, Settings, Tls, Transport };
