import * as ClaudeAgentLanguageModel from "./claude-agent-language-model.mjs";
import { ID } from '../../../../../../schema/src/provider.mjs';
import { make as make$1 } from './convert-claude-stream.mjs';
import { HEADER, SESSION_HEADER, FORK_HEADER } from './request-kind.mjs';
import { AGENT_OPTION, INSTRUCTIONS_OPTION, make, utility } from './system-prompt.mjs';

class Model {
  constructor(modelId, dependencies, connection = {}) {
    this.modelId = modelId;
    this.dependencies = dependencies;
    this.connection = connection;
  }
  specificationVersion = "v3";
  provider = ID.claudeAgent;
  supportedUrls = {};
  async doGenerate(_options) {
    throw new Error("Claude Agent models only support streaming");
  }
  async doStream(options) {
    const abort = new AbortController();
    const signal = options.abortSignal ? AbortSignal.any([abort.signal, options.abortSignal]) : abort.signal;
    const tools = options.toolChoice?.type === "none" ? [] : (options.tools ?? []).filter((tool) => tool.type === "function");
    const headers = options.headers ?? {};
    const kind = headers[HEADER];
    const session = headers[SESSION_HEADER];
    const settings = options.providerOptions?.[ID.claudeAgent];
    const role = settings?.[AGENT_OPTION];
    const agent = typeof role === "string" ? role : void 0;
    const loaded = settings?.[INSTRUCTIONS_OPTION];
    const instructions = typeof loaded === "string" ? loaded : void 0;
    const effort = parseEffort(settings?.effort);
    const primary = kind === "primary";
    const branch = kind === "generate" || kind === "compaction";
    const sessionID = primary ? session : void 0;
    const sourceID = primary ? headers[FORK_HEADER] : branch ? session : void 0;
    const offered = primary || branch ? tools : [];
    const convert = make$1(offered);
    const system = primary || branch ? make(agent, instructions) : utility(options.prompt);
    let cancelled = false;
    let task;
    const stream = new ReadableStream({
      start: (controller) => {
        controller.enqueue({ type: "stream-start", warnings: [] });
        task = this.dependencies.run(
          {
            sessionID,
            sourceID,
            model: this.modelId,
            effort,
            maxOutputTokens: options.maxOutputTokens,
            connection: this.connection,
            system,
            prompt: options.prompt,
            tools: offered,
            emit: (message) => {
              if (cancelled) return;
              for (const part of convert(message)) controller.enqueue(part);
            }
          },
          signal
        ).then(
          () => {
            if (!cancelled) controller.close();
          },
          (error) => {
            if (!cancelled) controller.error(error);
          }
        );
      },
      cancel: () => {
        cancelled = true;
        abort.abort();
        return task;
      }
    });
    return { stream };
  }
}
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
function parseEffort(value) {
  if (value === void 0) return void 0;
  const effort = EFFORTS.find((effort2) => value === effort2);
  if (effort !== void 0) return effort;
  throw new Error("Claude Agent effort must be low, medium, high, xhigh or max");
}

export { Model };
