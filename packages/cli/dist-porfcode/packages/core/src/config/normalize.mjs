import * as ConfigNormalize from "./normalize.mjs";
import { isDeepStrictEqual } from 'node:util';
import { isRecord } from '../../../util/src/record.mjs';
import { Info } from '../../../schema/src/config.mjs';
import { Info as Info$3 } from '../../../schema/src/config/agent.mjs';
import { Info as Info$2 } from '../../../schema/src/config/command.mjs';
import { Info as Info$7, Keep } from '../../../schema/src/config/compaction.mjs';
import { Entry as Entry$2, Info as Info$b } from '../../../schema/src/config/formatter.mjs';
import { Entry as Entry$1, Info as Info$a } from '../../../schema/src/config/lsp.mjs';
import { Info as Info$1 } from '../../../schema/src/config/media.mjs';
import { Selection } from '../../../schema/src/config/model.mjs';
import { Server, Timeout } from '../../../schema/src/config/mcp.mjs';
import { Plugin } from '../../../schema/src/config/plugin.mjs';
import { Info as Info$8 } from '../../../schema/src/config/policy.mjs';
import { Info as Info$5 } from '../../../schema/src/config/provider.mjs';
import { Entry } from '../../../schema/src/config/reference.mjs';
import { Info as Info$9 } from '../../../schema/src/config/experimental.mjs';
import { Rule } from '../../../schema/src/permission.mjs';
import { Info as Info$4 } from '../v1/config/agent.mjs';
import { Info as Info$c } from '../v1/config/command.mjs';
import { Info as Info$6 } from '../v1/config/mcp.mjs';
import { Action } from '../v1/config/permission.mjs';
import { Spec } from '../v1/config/plugin.mjs';
import { Info as Info$d } from '../v1/config/provider.mjs';
import { modelSelection, providerID, migrateCommand, migrateAgent, migrateProvider, normalizeAction, renamedTool, migrateMcp, migrateMcpTimeout } from '../v1/config/migrate.mjs';
import { PositiveInt } from '../../../schema/src/schema.mjs';
import { Boolean, String as String$1, Literals, encodeUnknownOption, decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { isSome, flatMap, getOrThrow } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const options = { errors: "all", onExcessProperty: "ignore" };
const unsupportedTopLevel = ["logLevel", "server", "subagent_depth", "layout"];
const unsupportedExperimental = [
  "disable_paste_summary",
  "batch_tool",
  "openTelemetry",
  "primary_tools",
  "continue_loop_on_deny"
];
const unsupportedProvider = ["id", "whitelist", "blacklist"];
const unsupportedModel = ["release_date", "attachment", "reasoning", "temperature", "experimental"];
const LegacyAutoupdate = Literals([true, false, "notify"]);
function normalize(input) {
  if (!isRecord(input))
    return {
      type: "rejected",
      diagnostics: [
        { kind: "invalid", path: ["$"], message: "rejected configuration because its root is not an object" }
      ]
    };
  const diagnostics = [];
  const encoded = {};
  unsupportedTopLevel.forEach((key) => unsupportedIfPresent(input, key, [key], diagnostics));
  const legacySnapshots = own(input, "snapshot") ? decodeEncoded(Boolean, input.snapshot, ["snapshot"], diagnostics) : void 0;
  const legacyUpdate = own(input, "autoupdate") ? decodeValue(LegacyAutoupdate, input.autoupdate, ["autoupdate"], diagnostics) : void 0;
  const nativeUpdate = own(input, "update") ? decodeEncoded(Info.fields.update, input.update, ["update"], diagnostics) : void 0;
  const legacyShare = own(input, "autoshare") ? decodeValue(Boolean, input.autoshare, ["autoshare"], diagnostics) === true ? "auto" : void 0 : void 0;
  const legacyMedia = own(input, "attachment") ? decodeEncoded(Info$1, input.attachment, ["attachment"], diagnostics) : void 0;
  if (legacyMedia !== void 0) encoded.media = legacyMedia;
  if (legacySnapshots !== void 0) encoded.snapshots = legacySnapshots;
  const migratedUpdate = legacyUpdate === false ? "disable" : legacyUpdate === "notify" ? "notify" : legacyUpdate === true ? "auto" : void 0;
  const update = prefer(migratedUpdate, nativeUpdate, ["update"], diagnostics);
  if (update !== void 0) encoded.update = update;
  if (legacyShare !== void 0) encoded.share = legacyShare;
  const legacyReferences = decodeMap(input.reference, Entry, ["reference"], diagnostics, decodeEncoded);
  const nativeReferences = decodeMap(
    input.references,
    Entry,
    ["references"],
    diagnostics,
    decodeEncoded
  );
  mergeMap(
    encoded,
    "references",
    legacyReferences,
    nativeReferences,
    isRecord(input.reference) || isRecord(input.references),
    diagnostics
  );
  const legacyCommands = decodeMap(input.command, Info$c, ["command"], diagnostics, decodeValue);
  diagnoseSelectionMap(input.command, ["command"], diagnostics);
  const migratedCommands = mapValues(
    legacyCommands,
    (value) => canonical(Info$2, migrateCommand(value))
  );
  const nativeCommands = decodeMap(input.commands, Info$2, ["commands"], diagnostics, decodeEncoded);
  mergeMap(
    encoded,
    "commands",
    migratedCommands,
    nativeCommands,
    isRecord(input.command) || isRecord(input.commands),
    diagnostics
  );
  const legacyAgents = mapValues(
    decodeMap(input.agent, Info$4, ["agent"], diagnostics, decodeValue),
    (value) => canonical(Info$3, migrateAgent(value))
  );
  const legacySmallModel = own(input, "small_model") ? decodeValue(String$1, input.small_model, ["small_model"], diagnostics) : void 0;
  const migratedSmallModel = modelSelection(legacySmallModel);
  if (legacySmallModel && !migratedSmallModel)
    diagnostics.push({
      kind: "unsupported",
      path: ["small_model"],
      message: "omitted unsupported legacy model reference"
    });
  if (migratedSmallModel)
    legacyAgents.title = {
      model: migratedSmallModel,
      ...legacyAgents.title
    };
  const modeAgents = mapValues(
    decodeMap(input.mode, Info$4, ["mode"], diagnostics, decodeValue),
    (value) => canonical(Info$3, migrateAgent({ ...value, mode: "primary" }))
  );
  const migratedAgents = mergeMaps(legacyAgents, modeAgents, ["agents"], diagnostics);
  const nativeAgents = decodeMap(
    isRecord(input.agents) ? mapValues(
      input.agents,
      (agent) => isRecord(agent) && agent.permissions !== void 0 ? { ...agent, permissions: renameTools(agent.permissions) } : agent
    ) : input.agents,
    Info$3,
    ["agents"],
    diagnostics,
    decodeEncoded
  );
  diagnoseAgentUnsupported(input.agent, ["agent"], diagnostics);
  diagnoseAgentUnsupported(input.mode, ["mode"], diagnostics);
  mergeMap(
    encoded,
    "agents",
    migratedAgents,
    nativeAgents,
    migratedSmallModel !== void 0 || isRecord(input.agent) || isRecord(input.mode) || isRecord(input.agents),
    diagnostics
  );
  const legacyProviders = migrateProviders(input.provider, diagnostics);
  const nativeProviders = decodeMap(input.providers, Info$5, ["providers"], diagnostics, decodeEncoded);
  mergeMap(
    encoded,
    "providers",
    legacyProviders,
    nativeProviders,
    isRecord(input.provider) || isRecord(input.providers),
    diagnostics
  );
  const toolRules = migrateTools(input.tools, diagnostics);
  const permissionRules = migratePermissions(input.permission, diagnostics);
  const nativePermissions = decodeList(
    renameTools(input.permissions),
    Rule,
    ["permissions"],
    diagnostics,
    decodeEncoded
  );
  const permissions = [...toolRules, ...permissionRules, ...nativePermissions];
  if (permissions.length || Array.isArray(input.permissions)) encoded.permissions = permissions;
  const legacyPlugins = decodeList(input.plugin, Spec, ["plugin"], diagnostics, decodeValue).map(
    (plugin) => typeof plugin === "string" ? plugin : { package: plugin[0], options: plugin[1] }
  );
  const nativePlugins = decodeList(input.plugins, Plugin, ["plugins"], diagnostics, decodeEncoded);
  if (legacyPlugins.length || nativePlugins.length || Array.isArray(input.plugin) || Array.isArray(input.plugins))
    encoded.plugins = [...legacyPlugins, ...nativePlugins];
  normalizeSkills(input, encoded, diagnostics);
  normalizeMcp(input, encoded, diagnostics);
  normalizeCompaction(input, encoded, diagnostics);
  normalizePolicies(input, encoded, diagnostics);
  normalizeExperimental(input, encoded, diagnostics);
  normalizeWatcher(input, encoded, diagnostics);
  normalizeSelection("formatter", input, encoded, diagnostics);
  normalizeSelection("lsp", input, encoded, diagnostics);
  const model = own(input, "model") ? decodeValue(Selection, input.model, ["model"], diagnostics) : void 0;
  if (model) encoded.model = { ...model, providerID: providerID(model.providerID) };
  const nativeAtomic = {
    $schema: Info.fields.$schema,
    shell: Info.fields.shell,
    default_agent: Info.fields.default_agent,
    share: Info.fields.share,
    enterprise: Info.fields.enterprise,
    username: Info.fields.username,
    timezone: Info.fields.timezone,
    automations: Info.fields.automations,
    snapshots: Info.fields.snapshots,
    media: Info.fields.media,
    tool_output: Info.fields.tool_output,
    websearch: Info.fields.websearch,
    worktree: Info.fields.worktree,
    warming: Info.fields.warming
  };
  Object.entries(nativeAtomic).forEach(([key, schema]) => {
    if (!own(input, key)) return;
    const value = decodeEncoded(schema, input[key], [key], diagnostics);
    if (value === void 0) return;
    overlay(encoded, key, value, [key], diagnostics);
  });
  const instructions = decodeList(input.instructions, String$1, ["instructions"], diagnostics, decodeEncoded);
  if (instructions.length || Array.isArray(input.instructions)) encoded.instructions = instructions;
  return { type: "normalized", encoded, diagnostics };
}
function normalizeSkills(input, encoded, diagnostics) {
  if (!own(input, "skills")) return;
  if (Array.isArray(input.skills)) {
    encoded.skills = decodeList(input.skills, String$1, ["skills"], diagnostics, decodeEncoded);
    return;
  }
  if (!isRecord(input.skills)) {
    invalid(["skills"], diagnostics);
    return;
  }
  encoded.skills = [
    ...decodeList(input.skills.paths, String$1, ["skills", "paths"], diagnostics, decodeEncoded),
    ...decodeList(input.skills.urls, String$1, ["skills", "urls"], diagnostics, decodeEncoded)
  ];
}
function normalizeMcp(input, encoded, diagnostics) {
  const legacyServers = {};
  const nativeServers = {};
  const timeout = {};
  if (isRecord(input.experimental) && own(input.experimental, "mcp_timeout")) {
    const value = decodeEncoded(
      PositiveInt,
      input.experimental.mcp_timeout,
      ["experimental", "mcp_timeout"],
      diagnostics
    );
    if (value !== void 0) {
      timeout.catalog = value;
      timeout.execution = value;
    }
  }
  if (own(input, "mcp")) {
    if (!isRecord(input.mcp)) invalid(["mcp"], diagnostics);
    if (isRecord(input.mcp)) {
      Object.entries(input.mcp).forEach(([name, value]) => {
        const path = ["mcp", name];
        if (isEnabledOnlyMcp(value)) {
          diagnostics.push({ kind: "unsupported", path, message: "omitted enabled-only legacy MCP entry" });
          return;
        }
        if (name === "servers" && !isDirectLegacyMcp(value)) {
          Object.entries(
            decodeMap(expandServerTimeouts(value), Server, path, diagnostics, decodeEncoded)
          ).forEach(([key, server2]) => setOwn(nativeServers, key, server2));
          return;
        }
        if (name === "timeout" && !isDirectLegacyMcp(value)) {
          normalizeMcpTimeout(
            typeof value === "number" ? migrateMcpTimeout(value) : value,
            timeout,
            path,
            diagnostics
          );
          return;
        }
        const server = decodeValue(Info$6, camelCaseLegacyOAuth(value), path, diagnostics);
        if (server !== void 0)
          setOwn(legacyServers, name, canonical(Server, migrateMcp(server)));
      });
    }
  }
  const servers = mergeMaps(legacyServers, nativeServers, ["mcp", "servers"], diagnostics);
  if (!Object.keys(servers).length && !Object.keys(timeout).length) {
    if (isRecord(input.mcp) && !Object.keys(input.mcp).length) encoded.mcp = {};
    return;
  }
  encoded.mcp = {
    ...Object.keys(timeout).length ? { timeout } : {},
    ...Object.keys(servers).length ? { servers } : {}
  };
}
const LegacyOAuthKeys = /* @__PURE__ */ new Map([
  ["client_id", "clientId"],
  ["client_secret", "clientSecret"],
  ["callback_port", "callbackPort"],
  ["redirect_uri", "redirectUri"]
]);
function camelCaseLegacyOAuth(value) {
  if (!isRecord(value) || !isRecord(value.oauth)) return value;
  const oauth = value.oauth;
  return {
    ...value,
    oauth: Object.fromEntries(
      Object.entries(oauth).map(([key, field]) => {
        const camel = LegacyOAuthKeys.get(key);
        return camel && !own(oauth, camel) ? [camel, field] : [key, field];
      })
    )
  };
}
function expandServerTimeouts(value) {
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([name, server]) => [
      name,
      isRecord(server) && typeof server.timeout === "number" ? { ...server, timeout: migrateMcpTimeout(server.timeout) } : server
    ])
  );
}
function normalizeMcpTimeout(value, timeout, path, diagnostics) {
  if (!isRecord(value)) {
    invalid(path, diagnostics);
    return;
  }
  const recognized = Object.entries(Timeout.fields).filter(([key]) => own(value, key));
  if (Object.keys(value).length && !recognized.length) {
    invalid(path, diagnostics);
    return;
  }
  recognized.forEach(([key, field]) => {
    const leaf = decodeEncoded(field, value[key], [...path, key], diagnostics);
    if (leaf === void 0) return;
    overlay(timeout, key, leaf, [...path, key], diagnostics);
  });
}
function normalizeCompaction(input, encoded, diagnostics) {
  if (!own(input, "compaction")) return;
  if (!isRecord(input.compaction)) {
    invalid(["compaction"], diagnostics);
    return;
  }
  unsupportedIfPresent(input.compaction, "tail_turns", ["compaction", "tail_turns"], diagnostics);
  unsupportedIfPresent(input.compaction, "prune", ["compaction", "prune"], diagnostics);
  const result = {};
  for (const key of ["auto", "background"]) {
    if (!own(input.compaction, key)) continue;
    const value = decodeEncoded(
      Info$7.fields[key],
      input.compaction[key],
      ["compaction", key],
      diagnostics
    );
    if (value !== void 0) result[key] = value;
  }
  const legacyTokens = own(input.compaction, "preserve_recent_tokens") ? decodeEncoded(
    Keep.fields.tokens,
    input.compaction.preserve_recent_tokens,
    ["compaction", "preserve_recent_tokens"],
    diagnostics
  ) : void 0;
  const nativeKeep = isRecord(input.compaction.keep) ? input.compaction.keep : void 0;
  if (own(input.compaction, "keep") && !nativeKeep) invalid(["compaction", "keep"], diagnostics);
  const nativeTokens = nativeKeep && own(nativeKeep, "tokens") ? decodeEncoded(
    Keep.fields.tokens,
    nativeKeep.tokens,
    ["compaction", "keep", "tokens"],
    diagnostics
  ) : void 0;
  const tokens = prefer(legacyTokens, nativeTokens, ["compaction", "keep", "tokens"], diagnostics);
  if (tokens !== void 0) result.keep = { tokens };
  const legacyBuffer = own(input.compaction, "reserved") ? decodeEncoded(
    Info$7.fields.buffer,
    input.compaction.reserved,
    ["compaction", "reserved"],
    diagnostics
  ) : void 0;
  const nativeBuffer = own(input.compaction, "buffer") ? decodeEncoded(Info$7.fields.buffer, input.compaction.buffer, ["compaction", "buffer"], diagnostics) : void 0;
  const buffer = prefer(legacyBuffer, nativeBuffer, ["compaction", "buffer"], diagnostics);
  if (buffer !== void 0) result.buffer = buffer;
  if (Object.keys(result).length || !Object.keys(input.compaction).length) encoded.compaction = result;
}
function normalizePolicies(input, encoded, diagnostics) {
  const generated = [];
  const enabled = decodeProviderList(input, "enabled_providers", diagnostics);
  if (enabled.present && (!enabled.nonEmpty || enabled.values.length)) {
    generated.push({ action: "provider.use", resource: "*", effect: "deny" });
    generated.push(
      ...enabled.values.map((resource) => ({
        action: "provider.use",
        resource: providerID(resource),
        effect: "allow"
      }))
    );
  }
  const disabled = decodeProviderList(input, "disabled_providers", diagnostics);
  generated.push(
    ...disabled.values.map((resource) => ({
      action: "provider.use",
      resource: providerID(resource),
      effect: "deny"
    }))
  );
  const experimental = isRecord(input.experimental) ? decodeList(
    input.experimental.policies,
    Info$8,
    ["experimental", "policies"],
    diagnostics,
    decodeEncoded
  ) : [];
  const native = decodeList(input.policies, Info$8, ["policies"], diagnostics, decodeEncoded);
  if (generated.length || experimental.length || native.length || Array.isArray(input.policies) || isRecord(input.experimental) && Array.isArray(input.experimental.policies))
    encoded.policies = [...generated, ...experimental, ...native];
}
function normalizeExperimental(input, encoded, diagnostics) {
  const result = {};
  if (own(input, "experimental")) {
    if (!isRecord(input.experimental)) invalid(["experimental"], diagnostics);
    if (isRecord(input.experimental)) {
      const experimental = input.experimental;
      unsupportedExperimental.forEach(
        (key) => unsupportedIfPresent(experimental, key, ["experimental", key], diagnostics)
      );
      for (const key of ["automations", "schedules"]) {
        if (!own(experimental, key)) continue;
        diagnostics.push({
          kind: "removed",
          path: ["experimental", key],
          message: "Use the top-level automations setting. Automations are enabled by default."
        });
      }
      Object.entries(Info$9.fields).forEach(([key, schema]) => {
        if (key === "policies" || !own(experimental, key)) return;
        const value = decodeEncoded(schema, experimental[key], ["experimental", key], diagnostics);
        if (value !== void 0) result[key] = value;
      });
    }
  }
  if (Object.keys(result).length || isRecord(input.experimental) && !Object.keys(input.experimental).length)
    encoded.experimental = result;
}
function normalizeWatcher(input, encoded, diagnostics) {
  if (!own(input, "watcher")) return;
  if (!isRecord(input.watcher)) {
    invalid(["watcher"], diagnostics);
    return;
  }
  const ignore = decodeList(input.watcher.ignore, String$1, ["watcher", "ignore"], diagnostics, decodeEncoded);
  encoded.watcher = ignore.length || Array.isArray(input.watcher.ignore) ? { ignore } : {};
}
const selectionKeys = {
  formatter: { info: Info$b, entry: Entry$2 },
  lsp: { info: Info$a, entry: Entry$1 }
};
function normalizeSelection(key, input, encoded, diagnostics) {
  if (!own(input, key)) return;
  const value = input[key];
  if (typeof value === "boolean") {
    const decoded = decodeEncoded(selectionKeys[key].info, value, [key], diagnostics);
    if (decoded !== void 0) encoded[key] = decoded;
    return;
  }
  const entries = decodeMap(value, selectionKeys[key].entry, [key], diagnostics, decodeEncoded);
  if (isRecord(value) && (!Object.keys(value).length || Object.keys(entries).length)) encoded[key] = entries;
}
function migrateTools(value, diagnostics) {
  if (value === void 0) return [];
  if (!isRecord(value)) {
    invalid(["tools"], diagnostics);
    return [];
  }
  return Object.entries(value).flatMap(([action, raw]) => {
    const enabled = decodeValue(Boolean, raw, ["tools", action], diagnostics);
    if (enabled === void 0) return [];
    return [{ action: normalizeAction(action), resource: "*", effect: enabled ? "allow" : "deny" }];
  });
}
function renameTools(rules) {
  if (!Array.isArray(rules)) return rules;
  return rules.map(
    (rule) => isRecord(rule) && typeof rule.action === "string" ? { ...rule, action: renamedTool(rule.action) } : rule
  );
}
function migratePermissions(value, diagnostics) {
  if (value === void 0) return [];
  if (typeof value === "string") {
    const effect = decodeValue(Action, value, ["permission"], diagnostics);
    return effect === void 0 ? [] : [{ action: "*", resource: "*", effect }];
  }
  if (!isRecord(value)) {
    invalid(["permission"], diagnostics);
    return [];
  }
  return Object.entries(value).flatMap(([action, raw]) => {
    if (typeof raw === "string") {
      const effect = decodeValue(Action, raw, ["permission", action], diagnostics);
      return effect === void 0 ? [] : [{ action: normalizeAction(action), resource: "*", effect }];
    }
    if (!isRecord(raw)) {
      invalid(["permission", action], diagnostics);
      return [];
    }
    return Object.entries(raw).flatMap(([resource, effect], index) => {
      const decoded = decodeValue(Action, effect, ["permission", action, String(index)], diagnostics);
      return decoded === void 0 ? [] : [{ action: normalizeAction(action), resource, effect: decoded }];
    });
  });
}
function migrateProviders(value, diagnostics) {
  if (value === void 0) return {};
  if (!isRecord(value)) {
    invalid(["provider"], diagnostics);
    return {};
  }
  const candidates = Object.entries(value).flatMap(([name, raw]) => {
    const path = ["provider", name];
    diagnoseProviderUnsupported(raw, path, diagnostics);
    if (invalidProviderOverlays(raw, path, diagnostics)) return [];
    const provider = decodeValue(Info$d, raw, path, diagnostics);
    if (provider === void 0) return [];
    const destination = providerID(name);
    return [
      {
        name,
        destination,
        provider: canonical(Info$5, migrateProvider(name, provider))
      }
    ];
  });
  const current = new Set(candidates.filter((item) => item.name === item.destination).map((item) => item.destination));
  const result = {};
  candidates.forEach((item) => {
    if (item.name !== item.destination && current.has(item.destination)) return;
    setOwn(result, item.destination, item.provider);
  });
  return result;
}
function invalidProviderOverlays(value, path, diagnostics) {
  if (!isRecord(value) || !isRecord(value.options)) return false;
  const headersInvalid = own(value.options, "headers") && (!isPlainRecord(value.options.headers) || Object.values(value.options.headers).some((item) => typeof item !== "string"));
  const bodyInvalid = own(value.options, "body") && !isPlainRecord(value.options.body);
  if (headersInvalid) invalid([...path, "options", "headers"], diagnostics);
  if (bodyInvalid) invalid([...path, "options", "body"], diagnostics);
  return headersInvalid || bodyInvalid;
}
function diagnoseProviderUnsupported(value, path, diagnostics) {
  if (!isRecord(value)) return;
  unsupportedProvider.forEach((key) => unsupportedIfPresent(value, key, [...path, key], diagnostics));
  if (!isRecord(value.models)) return;
  Object.entries(value.models).forEach(([name, model]) => {
    if (!isRecord(model)) return;
    unsupportedModel.forEach((key) => unsupportedIfPresent(model, key, [...path, "models", name, key], diagnostics));
    if (own(model, "status") && model.status !== "deprecated")
      unsupportedIfPresent(model, "status", [...path, "models", name, "status"], diagnostics);
    if (own(model, "interleaved") && typeof model.interleaved === "boolean")
      unsupportedIfPresent(model, "interleaved", [...path, "models", name, "interleaved"], diagnostics);
  });
}
function diagnoseAgentUnsupported(value, path, diagnostics) {
  if (!isRecord(value)) return;
  Object.entries(value).forEach(([name, agent]) => {
    if (!isRecord(agent)) return;
    unsupportedIfPresent(agent, "name", [...path, name, "name"], diagnostics);
    diagnoseSelection(agent, [...path, name], diagnostics);
  });
}
function diagnoseSelectionMap(value, path, diagnostics) {
  if (!isRecord(value)) return;
  Object.entries(value).forEach(([name, entry]) => {
    if (isRecord(entry)) diagnoseSelection(entry, [...path, name], diagnostics);
  });
}
function diagnoseSelection(value, path, diagnostics) {
  const modelValid = typeof value.model === "string" && modelSelection(value.model) !== void 0;
  if (own(value, "model") && typeof value.model === "string" && !modelValid)
    diagnostics.push({
      kind: "unsupported",
      path: [...path, "model"],
      message: "omitted unsupported legacy model reference"
    });
  if (own(value, "variant") && typeof value.variant === "string" && (!modelValid || value.variant.length === 0 || value.variant.includes("#")))
    diagnostics.push({
      kind: "unsupported",
      path: [...path, "variant"],
      message: "omitted unsupported legacy model variant"
    });
}
function decodeProviderList(input, key, diagnostics) {
  if (!own(input, key)) return { present: false, nonEmpty: false, values: [] };
  if (!Array.isArray(input[key])) {
    invalid([key], diagnostics);
    return { present: true, nonEmpty: true, values: [] };
  }
  return {
    present: true,
    nonEmpty: input[key].length > 0,
    values: decodeList(input[key], String$1, [key], diagnostics, decodeValue)
  };
}
function decodeMap(value, schema, path, diagnostics, decode) {
  if (value === void 0) return {};
  if (!isRecord(value)) {
    invalid(path, diagnostics);
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).flatMap(([name, raw]) => {
      const decoded = decode(schema, raw, [...path, name], diagnostics);
      return decoded === void 0 ? [] : [[name, decoded]];
    })
  );
}
function decodeList(value, schema, path, diagnostics, decode) {
  if (value === void 0) return [];
  if (!Array.isArray(value)) {
    invalid(path, diagnostics);
    return [];
  }
  return value.flatMap((item, index) => {
    const decoded = decode(schema, item, [...path, String(index)], diagnostics);
    return decoded === void 0 ? [] : [decoded];
  });
}
function decodeOption(schema, value) {
  return decodeUnknownOption(schema, options)(value);
}
function roundTrip(schema, value) {
  return decodeOption(schema, value).pipe(
    flatMap((decoded) => encodeUnknownOption(schema, options)(decoded))
  );
}
function decodeValue(schema, value, path, diagnostics) {
  const decoded = decodeOption(schema, value);
  if (isSome(decoded)) return decoded.value;
  invalid(path, diagnostics);
  return void 0;
}
function decodeEncoded(schema, value, path, diagnostics) {
  const encoded = roundTrip(schema, value);
  if (isSome(encoded)) return plain(encoded.value);
  invalid(path, diagnostics);
  return void 0;
}
function canonical(schema, value) {
  return plain(getOrThrow(roundTrip(schema, plain(value))));
}
function plain(value) {
  if (Array.isArray(value)) return value.map(plain);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, item]) => item === void 0 ? [] : [[key, plain(item)]])
  );
}
function mergeMap(target, key, legacy, native, present, diagnostics) {
  const merged = mergeMaps(legacy, native, [key], diagnostics);
  if (present) target[key] = merged;
}
function mergeMaps(legacy, native, path, diagnostics) {
  const result = Object.fromEntries(Object.entries(legacy));
  Object.entries(native).forEach(([name, value]) => {
    if (own(result, name) && !isDeepStrictEqual(result[name], value)) conflict([...path, name], diagnostics);
    setOwn(result, name, value);
  });
  return result;
}
function mapValues(input, map) {
  return Object.fromEntries(
    Object.entries(input).flatMap(([key, value]) => {
      const mapped = map(value);
      return mapped === void 0 ? [] : [[key, mapped]];
    })
  );
}
function overlay(target, key, value, path, diagnostics) {
  if (own(target, key) && !isDeepStrictEqual(target[key], value)) conflict(path, diagnostics);
  target[key] = value;
}
function prefer(legacy, native, path, diagnostics) {
  if (native === void 0) return legacy;
  if (legacy !== void 0 && !isDeepStrictEqual(legacy, native)) conflict(path, diagnostics);
  return native;
}
function unsupportedIfPresent(value, key, path, diagnostics) {
  if (!own(value, key)) return;
  diagnostics.push({ kind: "unsupported", path, message: "omitted unsupported legacy setting" });
}
function invalid(path, diagnostics) {
  diagnostics.push({ kind: "invalid", path, message: "skipped malformed recognized value" });
}
function conflict(path, diagnostics) {
  diagnostics.push({ kind: "conflict", path, message: "retained native value over legacy value" });
}
function isDirectLegacyMcp(value) {
  return isRecord(value) && (value.type === "local" || value.type === "remote");
}
function isEnabledOnlyMcp(value) {
  return isRecord(value) && !own(value, "type") && typeof value.enabled === "boolean";
}
function isPlainRecord(value) {
  if (!isRecord(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
function own(value, key) {
  return Object.hasOwn(value, key);
}
function setOwn(value, key, item) {
  Object.defineProperty(value, key, { value: item, enumerable: true, configurable: true, writable: true });
}

export { normalize };
