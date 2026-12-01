import * as ConfigProvider from "./provider.mjs";
import { USDPerMillionTokens } from '../money.mjs';
import { VariantID, Capabilities, Family, Type, ID as ID$1, Settings as Settings$2 } from '../model.mjs';
import { ProviderCompatibility, Compatibility } from '../model-compatibility.mjs';
import { ID, Settings as Settings$1 } from '../provider.mjs';
import { optional } from '../schema.mjs';
import { Class, Record, String, Array as ArraySchema, Boolean, Union, Struct, StructWithRest, isPattern, Literal, Int, Json, UndefinedOr } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { omit } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';

const Settings = StructWithRest(Struct(Settings$1.schema.fields), [
  Record(String, UndefinedOr(Json))
]).annotate({ identifier: "Config.Provider.Settings" });
const ModelSettings = StructWithRest(Struct(Settings$2.schema.fields), [
  Record(String, UndefinedOr(Json))
]).annotate({ identifier: "Config.Model.Settings" });
const JsonRecord = Record(String, Json);
const Overlays = {
  settings: Settings.pipe(optional),
  headers: Record(String, String).pipe(optional),
  body: JsonRecord.pipe(optional)
};
const ModelOverlays = {
  settings: ModelSettings.pipe(optional),
  headers: Record(String, String).pipe(optional),
  body: JsonRecord.pipe(optional)
};
class Request extends Class("Config.Provider.Request")({
  headers: Overlays.headers,
  body: Overlays.body
}) {
}
class Cache extends Class("Config.Model.Cost.Cache")({
  read: USDPerMillionTokens.pipe(optional),
  write: USDPerMillionTokens.pipe(optional)
}) {
}
class Cost extends Class("Config.Model.Cost")({
  tier: Struct({
    type: Literal("context"),
    size: Int
  }).pipe(optional),
  input: USDPerMillionTokens,
  output: USDPerMillionTokens,
  cache: Cache.pipe(optional)
}) {
}
class Limit extends Class("Config.Model.Limit")({
  context: Int.pipe(optional),
  input: Int.pipe(optional),
  output: Int.pipe(optional)
}) {
}
const Reasoning = Union([
  Struct({ supported: Literal(false) }),
  Struct({
    supported: Literal(true),
    toggle: Boolean.pipe(optional),
    effort: String.pipe(ArraySchema, optional),
    budget: Struct({
      min: Int.pipe(optional),
      max: Int.pipe(optional)
    }).pipe(optional)
  })
]).annotate({ identifier: "Config.Model.Reasoning" });
class ModelConfig extends Class("Config.Model")({
  modelID: ID$1.pipe(optional),
  type: Type.pipe(optional),
  family: Family.pipe(optional),
  name: String.pipe(optional),
  releaseDate: String.check(isPattern(/^\d{4}-\d{2}(-\d{2})?$/u)).annotate({ description: "Release date as YYYY-MM-DD or YYYY-MM" }).pipe(optional),
  compatibility: Compatibility.pipe(optional),
  package: String.pipe(optional),
  ...ModelOverlays,
  // Partial: unset fields fall back to the base model's capabilities, then the defaults.
  capabilities: Capabilities.mapFields((fields) => ({
    tools: optional(fields.tools),
    freeform: fields.freeform,
    input: optional(fields.input),
    output: optional(fields.output),
    temperature: fields.temperature,
    reasoning: Reasoning.pipe(optional)
  })).annotate({ identifier: "Config.Model.Capabilities" }).pipe(optional),
  variants: Struct({
    id: VariantID,
    ...ModelOverlays,
    // The prompt cache belongs to the model, so a variant can't change it.
    settings: StructWithRest(
      Struct(omit(ModelSettings.schema.fields, ["cache"])),
      ModelSettings.records
    ).annotate({ identifier: "Config.Model.VariantSettings" }).pipe(optional)
  }).pipe(ArraySchema, optional),
  cost: Union([Cost, Cost.pipe(ArraySchema)]).pipe(optional),
  disabled: Boolean.pipe(optional),
  limit: Limit.pipe(optional)
}) {
}
let Info$1 = class Info extends Class("Config.Provider")({
  canonical: ID.pipe(optional),
  name: String.pipe(optional),
  env: String.pipe(ArraySchema, optional),
  package: String.pipe(optional),
  // Defaults for every model of this provider; model compatibility overrides individual fields.
  compatibility: ProviderCompatibility.pipe(optional),
  ...Overlays,
  models: Record(String, ModelConfig).pipe(optional)
}) {
};

export { Info$1 as Info, ModelSettings, Overlays, Reasoning, Request, Settings };
