import { Info as Info$1 } from '../../../tui/src/config/index.mjs';
import { Struct, optional, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const SchemaURL = "https://opencode.ai/v2/cli.json";
const Info = Struct({
  $schema: optional(String).annotate({ description: "JSON Schema for CLI configuration" }),
  ...Info$1.fields
});
function normalizeLegacyTabs(info) {
  if (info?.tabs?.enabled === void 0) return info;
  const tabs = { ...info.tabs };
  tabs.mode ??= tabs.enabled ? "on" : "off";
  delete tabs.enabled;
  return { ...info, tabs };
}

export { Info, SchemaURL, normalizeLegacyTabs };
