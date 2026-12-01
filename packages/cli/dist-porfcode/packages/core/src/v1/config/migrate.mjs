import * as ConfigMigrateV1 from "./migrate.mjs";
import { Info as Info$1 } from '../../../../schema/src/config/agent.mjs';
import { Selection } from '../../../../schema/src/config/model.mjs';
import './agent.mjs';
import './command.mjs';
import './mcp.mjs';
import './permission.mjs';
import './provider.mjs';
import { provider, compatibleModel, model } from './provider-options.mjs';
import '../../provider.mjs';
import { compatibility } from '../../model.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, decodeUnknownSync, fromJsonString } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { aisdk, packageName } from '../../aisdk-native.mjs';

const decodeOptions = { errors: "all", onExcessProperty: "ignore" };
const decodeAgent = decodeUnknownSync(fromJsonString(Info$1), decodeOptions);
const decodeSelection = decodeUnknownOption(Selection);
function permissions(info) {
  const rules = (info ?? []).flatMap(([key, rule]) => {
    const action = normalizeAction(key);
    if (typeof rule === "string") return [{ action, resource: "*", effect: rule }];
    return rule.map(([resource, effect]) => ({ action, resource, effect }));
  });
  return rules.length ? rules : void 0;
}
function normalizeAction(action) {
  if (action === "write" || action === "patch" || action === "apply_patch") return "edit";
  if (action === "task") return "subagent";
  if (action === "bash") return "shell";
  return renamedTool(action);
}
function renamedTool(action) {
  if (action === "experimental_image_generate") return "generate_image";
  if (action === "experimental_video_generate") return "generate_video";
  return action;
}
function migrateAgent(info) {
  const body = {
    ...info.options,
    ...info.temperature === void 0 ? {} : { temperature: info.temperature },
    ...info.top_p === void 0 ? {} : { top_p: info.top_p }
  };
  return decodeAgent(
    JSON.stringify({
      model: modelSelection(info.model, info.variant),
      request: Object.keys(body).length ? { body } : void 0,
      system: info.prompt,
      description: info.description,
      mode: info.mode,
      hidden: info.hidden,
      color: info.color === void 0 ? void 0 : info.color.startsWith("#") ? info.color : "#aaaaaa",
      steps: info.steps,
      disabled: info.disable,
      permissions: permissions(info.permission)
    })
  );
}
function migrateCommand(command) {
  return {
    template: command.template,
    description: command.description,
    agent: command.agent,
    model: modelSelection(command.model, command.variant),
    subagent: command.subtask
  };
}
function modelSelection(input, variant) {
  const selection = getOrUndefined(decodeSelection(input));
  if (selection === void 0) return void 0;
  const selected = selection.variant ?? variant;
  return {
    providerID: providerID(selection.providerID),
    model: selection.model,
    ...selected === void 0 || selected.length === 0 || selected.includes("#") ? {} : { variant: selected }
  };
}
function migrateMcpTimeout(timeout) {
  return { startup: timeout, catalog: timeout, execution: timeout };
}
function migrateMcp(info) {
  const disabled = info.enabled === void 0 ? void 0 : !info.enabled;
  if (info.type === "local")
    return {
      type: info.type,
      command: info.command,
      cwd: info.cwd,
      environment: info.environment,
      disabled,
      codemode: info.codemode,
      timeout: info.timeout === void 0 ? void 0 : migrateMcpTimeout(info.timeout)
    };
  return {
    type: info.type,
    url: info.url,
    headers: info.headers,
    oauth: info.oauth && {
      client_id: info.oauth.clientId,
      client_secret: info.oauth.clientSecret,
      scope: info.oauth.scope,
      callback_port: info.oauth.callbackPort,
      redirect_uri: info.oauth.redirectUri
    },
    disabled,
    codemode: info.codemode,
    timeout: info.timeout === void 0 ? void 0 : migrateMcpTimeout(info.timeout)
  };
}
function migrateProvider(sourceID, info) {
  if (sourceID === "azure-cognitive-services") return migrateAzureCognitiveServicesProvider(info);
  if (sourceID === "google-vertex-anthropic") return migrateGoogleVertexAnthropicProvider(info);
  return migrateStandardProvider(info);
}
function migrateStandardProvider(info) {
  const { setCacheKey, ...rest } = info.options ?? {};
  const options = provider(rest);
  return {
    name: info.name,
    env: info.env,
    package: info.npm ? packageSpecifier(info.npm) : void 0,
    compatibility: setCacheKey === void 0 ? void 0 : { supportsPromptCacheKey: setCacheKey },
    settings: info.api ? { ...options.settings, baseURL: options.settings.baseURL || info.api } : info.options ? options.settings : void 0,
    headers: info.options && options.headers,
    body: info.options && options.body,
    models: info.models && Object.fromEntries(Object.entries(info.models).map(([name, model]) => [name, migrateModel(model, info.npm)]))
  };
}
function migrateAzureCognitiveServicesProvider(info) {
  const standard = migrateStandardProvider(info);
  const migrated = {
    ...standard,
    env: standard.env?.filter((name) => name !== "AZURE_COGNITIVE_SERVICES_RESOURCE_NAME")
  };
  if (info.npm !== "@ai-sdk/openai-compatible" || info.api) return migrated;
  return {
    ...migrated,
    settings: {
      ...migrated.settings,
      baseURL: "https://${AZURE_COGNITIVE_SERVICES_RESOURCE_NAME}.cognitiveservices.azure.com/openai"
    }
  };
}
function migrateGoogleVertexAnthropicProvider(info) {
  const migrated = migrateStandardProvider(info);
  const packageName = migrated.package ?? aisdk("@ai-sdk/google-vertex/anthropic");
  return {
    ...migrated,
    // The current Google Vertex provider includes Gemini and Claude. Keep the Anthropic SDK on Claude models
    // instead of changing the package inherited by every model on the provider.
    package: void 0,
    models: migrated.models && Object.fromEntries(
      Object.entries(migrated.models).map(([name, model]) => [
        name,
        model.package ? model : { ...model, package: packageName }
      ])
    )
  };
}
function packageSpecifier(npm) {
  const name = packageName(npm);
  return name.startsWith("@opencode/ai/") ? name : aisdk(npm);
}
function providerID(input) {
  if (input === "azure-cognitive-services") return "azure";
  if (input === "google-vertex-anthropic") return "google-vertex";
  return input;
}
function migrateModel(info, npm) {
  const disableThinkingBlockBinding = info.options?.thinking?.blockBinding === false || info.options?.reasoningConfig?.blockBinding === false;
  const options = info.options && { ...info.options };
  if (options && disableThinkingBlockBinding) {
    for (const key of ["thinking", "reasoningConfig"]) {
      if (options[key]?.blockBinding !== false) continue;
      const { blockBinding, ...rest } = options[key];
      if (Object.keys(rest).length) {
        options[key] = rest;
        continue;
      }
      delete options[key];
    }
  }
  const compatible = (info.provider?.npm ?? npm) === "@ai-sdk/openai-compatible";
  const split = (input) => compatible ? compatibleModel(input) : { settings: model(input), body: void 0 };
  const migrated = options && split(options);
  const settings = migrated?.settings;
  const compatibility$1 = compatibility(info.interleaved);
  const costs = info.cost && [
    {
      input: info.cost.input,
      output: info.cost.output,
      cache: { read: info.cost.cache_read, write: info.cost.cache_write }
    },
    ...info.cost.context_over_200k ? [
      {
        tier: { type: "context", size: 2e5 },
        input: info.cost.context_over_200k.input,
        output: info.cost.context_over_200k.output,
        cache: { read: info.cost.context_over_200k.cache_read, write: info.cost.context_over_200k.cache_write }
      }
    ] : []
  ];
  const capabilities = info.tool_call !== void 0 || info.modalities?.input !== void 0 || info.modalities?.output !== void 0 ? { tools: info.tool_call, input: info.modalities?.input, output: info.modalities?.output } : void 0;
  return {
    modelID: info.id,
    family: info.family,
    name: info.name,
    compatibility: disableThinkingBlockBinding ? { ...compatibility$1, supportsThinkingBlockBinding: false } : compatibility$1,
    package: info.provider?.npm ? packageSpecifier(info.provider.npm) : void 0,
    settings: info.provider?.api ? { ...settings, baseURL: info.provider.api } : settings,
    capabilities,
    headers: info.headers,
    body: migrated?.body,
    variants: info.variants && Object.entries(info.variants).map(([id, options2]) => ({ id, ...split(options2) })),
    cost: costs,
    disabled: info.status === "deprecated" ? true : void 0,
    limit: info.limit && {
      context: info.limit.context === void 0 ? void 0 : int(info.limit.context),
      input: info.limit.input === void 0 ? void 0 : int(info.limit.input),
      output: info.limit.output === void 0 ? void 0 : int(info.limit.output)
    }
  };
}
function int(value) {
  return Math.max(Number.MIN_SAFE_INTEGER, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(value)));
}

export { migrateAgent, migrateCommand, migrateMcp, migrateMcpTimeout, migrateProvider, modelSelection, normalizeAction, providerID, renamedTool };
