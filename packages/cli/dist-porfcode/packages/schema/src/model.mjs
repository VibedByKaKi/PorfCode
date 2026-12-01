import * as Model from "./model.mjs";
import { optional, statics } from './schema.mjs';
import { ID as ID$1, Settings as Settings$1, Package } from './provider.mjs';
import { Compatibility } from './model-compatibility.mjs';
export { MaxTokensField, MediaInput, ReasoningField } from './model-compatibility.mjs';
import { USDPerMillionTokens } from './money.mjs';
import { FreeformFormat } from './tool.mjs';
import { ephemeral, inventory } from './event.mjs';
import { String, brand, Struct, Union, Literals, StructWithRest, Record, Any, Boolean, Array as ArraySchema, Int, tag, Finite } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { pick, omit } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';

const ID = String.pipe(brand("Model.ID"));
const Updated = ephemeral({ type: "model.updated", schema: {} });
const Event = { Updated, Definitions: inventory(Updated) };
const VariantID = String.pipe(brand("Model.VariantID"));
const Ref = Struct({
  id: ID,
  providerID: ID$1,
  variant: VariantID.pipe(optional)
}).annotate({ identifier: "Model.Ref" }).pipe(
  statics((schema) => ({
    parse: (input) => {
      const providerEnd = input.indexOf("/");
      if (providerEnd <= 0) throw new Error(`Invalid model reference: ${input}`);
      const providerID = input.slice(0, providerEnd);
      const variantStart = input.indexOf("#", providerEnd + 1);
      const id = input.slice(providerEnd + 1, variantStart === -1 ? void 0 : variantStart);
      const variant = variantStart === -1 ? void 0 : input.slice(variantStart + 1);
      if (!id || providerID.includes("#") || variant !== void 0 && (!variant || variant.includes("#")))
        throw new Error(`Invalid model reference: ${input}`);
      return schema.make({
        providerID: ID$1.make(providerID),
        id: ID.make(id),
        ...variant ? { variant: VariantID.make(variant) } : {}
      });
    }
  }))
);
const Family = String.pipe(brand("Model.Family"));
const Type = Union([
  Literals(["chat", "decision", "image", "video", "realtime", "embedding", "transcription"]),
  String
]).annotate({ identifier: "Model.Type" });
const Settings = StructWithRest(
  Struct(pick(Settings$1.schema.fields, ["compaction", "cache", "encoding"])),
  // Provider packages may define arbitrary model-level options beyond OpenCode's shared compaction policy.
  [Record(String, Any)]
).annotate({ identifier: "Model.Settings" });
const VariantSettings = StructWithRest(
  Struct(omit(Settings.schema.fields, ["cache"])),
  Settings.records
).annotate({ identifier: "Model.VariantSettings" });
const Overlays = {
  settings: Settings.pipe(optional),
  headers: Record(String, String).pipe(optional),
  body: Record(String, Any).pipe(optional)
};
const Capabilities = Struct({
  tools: Boolean,
  /** Freeform tool input formats advertised by the selected API. Absent or empty means JSON tools only. */
  freeform: ArraySchema(FreeformFormat).pipe(optional),
  input: ArraySchema(String),
  output: ArraySchema(String),
  /** Whether the model accepts a sampling temperature. Unknown when unset. */
  temperature: Boolean.pipe(optional)
}).annotate({ identifier: "Model.Capabilities" }).pipe(
  statics(() => ({
    default: () => ({ tools: true, input: ["text", "image"], output: ["text"] })
  }))
);
const Cost = Struct({
  tier: Struct({
    type: tag("context"),
    size: Int
  }).pipe(optional),
  input: USDPerMillionTokens,
  output: USDPerMillionTokens,
  cache: Struct({
    read: USDPerMillionTokens,
    write: USDPerMillionTokens
  })
}).annotate({ identifier: "Model.Cost" });
const Variant = Struct({
  id: VariantID,
  ...Overlays,
  settings: VariantSettings.pipe(optional)
}).annotate({ identifier: "Model.Variant" });
const Speed = Struct({
  /** The same provider's model at its standard speed. */
  base: ID,
  /** The speed's name, such as "fast" or "flex". */
  id: String,
  /** Whether it is faster than the standard speed. A slower speed trades latency for a lower price. */
  faster: Boolean
}).annotate({ identifier: "Model.Speed" });
const Info = Struct({
  id: ID,
  modelID: ID,
  providerID: ID$1,
  canonical: ID$1.pipe(optional),
  type: Type.pipe(optional),
  family: Family.pipe(optional),
  name: String,
  compatibility: Compatibility.pipe(optional),
  package: Package.pipe(optional),
  ...Overlays,
  capabilities: Capabilities,
  variants: ArraySchema(Variant),
  /** Experimental: may change without compatibility guarantees. */
  experimental: Struct({ speed: Speed.pipe(optional) }).pipe(optional),
  time: Struct({
    released: Finite
  }),
  cost: ArraySchema(Cost),
  status: Literals(["alpha", "beta", "deprecated", "active"]),
  enabled: Boolean,
  limit: Struct({
    context: Int,
    input: Int.pipe(optional),
    output: Int
  })
}).annotate({ identifier: "Model.Info" }).pipe(
  statics(() => ({
    default: (providerID, id) => ({
      id,
      modelID: id,
      providerID,
      name: id,
      capabilities: Capabilities.default(),
      variants: [],
      time: { released: 0 },
      cost: [],
      status: "active",
      enabled: true,
      limit: { context: 2e5, output: 32e3 }
    })
  }))
);

export { Capabilities, Compatibility, Cost, Event, Family, ID, Info, Model, Overlays, Ref, Settings, Speed, Type, Variant, VariantID };
