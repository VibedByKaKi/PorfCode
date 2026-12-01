import * as ClaudeQueryOptions from "./query-options.mjs";
import os__default from 'node:os';
import path__default from 'node:path';
import { make } from '../tools/hooks.mjs';
import { make as make$1 } from '../tools/server.mjs';

const ISOLATION_ENV = {
  CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1",
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
  DISABLE_AUTO_COMPACT: "1",
  CLAUDE_CODE_ENABLE_AWAY_SUMMARY: "0",
  ENABLE_TOOL_SEARCH: "false",
  CLAUDE_CODE_DISABLE_ADVISOR_TOOL: "1",
  CLAUDE_CODE_DISABLE_NONSTREAMING_FALLBACK: "1",
  CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK: "1",
  // Raised so opencode's own truncation applies instead
  MAX_MCP_OUTPUT_TOKENS: "200000",
  // OpenCode changes the system prompt and tools mid-session (agent switches, instruction edits). Without this,
  // Claude Code replays thinking bound to the old prompt and the API rejects the request.
  CLAUDE_CODE_POLISHED_DEWDROP: "drop",
  // The SDK's default `sdk-ts` label uses the 5-hour plan limit about 1.8x faster (anthropics/claude-code#97074)
  CLAUDE_CODE_ENTRYPOINT: "opencode",
  // Skips OAuth, so the subscription would not be used
  CLAUDE_CODE_SIMPLE: void 0,
  // A shell-level effort override would take precedence over OpenCode's live effort settings.
  CLAUDE_CODE_EFFORT_LEVEL: void 0,
  // Caps every OpenCode tool call, which would fail subagents and permission prompts that run longer
  MCP_TOOL_TIMEOUT: void 0
};
function connectionEnv(connection) {
  const env = {};
  const settings = connection.settings ?? {};
  if (typeof settings.baseURL === "string") env.ANTHROPIC_BASE_URL = settings.baseURL;
  if (typeof settings.apiKey === "string") env.ANTHROPIC_API_KEY = settings.apiKey;
  if (typeof settings.authToken === "string") env.ANTHROPIC_AUTH_TOKEN = settings.authToken;
  if (typeof settings.headerTimeout === "number") env.API_TIMEOUT_MS = String(settings.headerTimeout);
  if (typeof settings.chunkTimeout === "number") env.CLAUDE_STREAM_IDLE_TIMEOUT_MS = String(settings.chunkTimeout);
  const dirs = configDirs(settings.configDir);
  if (dirs.length > 0) env.CLAUDE_CONFIG_DIR = dirs[0];
  const headers = [];
  for (const [name, value] of Object.entries(connection.headers ?? {})) {
    headers.push(`${name}: ${value}`);
  }
  if (headers.length > 0) env.ANTHROPIC_CUSTOM_HEADERS = headers.join("\n");
  if (connection.body !== void 0 && Object.keys(connection.body).length > 0) {
    env.CLAUDE_CODE_EXTRA_BODY = JSON.stringify(connection.body);
  }
  return env;
}
function configDirs(value) {
  const dirs = [];
  for (const item of Array.isArray(value) ? value : [value]) {
    if (typeof item !== "string") continue;
    const dir = item.startsWith("~/") ? path__default.join(os__default.homedir(), item.slice(2)) : item;
    dirs.push(path__default.resolve(dir));
  }
  return dirs;
}
function withoutDefaultFolder(connection, io) {
  if (connection.CLAUDE_CONFIG_DIR !== path__default.join(os__default.homedir(), ".claude")) return connection;
  if (io.env().CLAUDE_CONFIG_DIR !== void 0) return connection;
  const { CLAUDE_CONFIG_DIR: _, ...rest } = connection;
  return rest;
}
function base(input) {
  return {
    pathToClaudeCodeExecutable: input.executable,
    spawnClaudeCodeProcess: input.io.spawn,
    env: { ...input.io.env(), ...input.connection, ...ISOLATION_ENV },
    settingSources: [],
    settings: { disableAllHooks: true },
    // Without summaries, OpenCode has no reasoning text to display
    thinking: { type: "adaptive", display: "summarized" },
    strictMcpConfig: true,
    skills: [],
    tools: [],
    permissionMode: "dontAsk",
    allowedTools: ["mcp__opencode__*"],
    verbatimPrompts: true
  };
}
async function session(input) {
  const options = {
    ...base(input),
    cwd: input.directory,
    model: input.model,
    effort: input.effort,
    systemPrompt: input.system,
    includePartialMessages: true,
    persistSession: input.persist,
    hooks: make(input.pending),
    mcpServers: {}
  };
  if (input.maxOutputTokens !== void 0) {
    options.env = { ...options.env, CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(input.maxOutputTokens) };
  }
  if (input.tools.length > 0) options.mcpServers = { opencode: await make$1(input.tools, input.pending) };
  if (input.resume !== void 0) {
    options.resume = input.resume;
    return options;
  }
  options.sessionId = crypto.randomUUID();
  return options;
}

export { base, configDirs, connectionEnv, session, withoutDefaultFolder };
