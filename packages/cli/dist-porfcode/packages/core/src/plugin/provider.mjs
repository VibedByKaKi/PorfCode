import { AmazonBedrockPlugin } from './provider/amazon-bedrock.mjs';
import { CerebrasPlugin, KiloPlugin, LLMGatewayPlugin, NvidiaPlugin, ZenmuxPlugin } from './provider/attribution.mjs';
import { AzurePlugin } from './provider/azure.mjs';
import { ChatGPTPlugin } from './provider/chatgpt.mjs';
import { ClaudeAgentPlugin } from './provider/claude-agent/index.mjs';
import { CloudflareAIGatewayPlugin } from './provider/cloudflare-ai-gateway.mjs';
import { CloudflareWorkersAIPlugin } from './provider/cloudflare-workers-ai.mjs';
import { DatabricksPlugin } from './provider/databricks.mjs';
import { DigitalOceanPlugin } from './provider/digitalocean.mjs';
import { GithubCopilotPlugin } from './provider/github-copilot.mjs';
import { GitLabPlugin } from './provider/gitlab.mjs';
import { GoogleAIPlanPlugin } from './provider/google-ai-plan.mjs';
import { GoogleVertexPlugin } from './provider/google-vertex.mjs';
import { LMStudioPlugin } from './provider/lmstudio.mjs';
import { ModalPlugin } from './provider/modal.mjs';
import { NeonPlugin } from './provider/neon.mjs';
import { OllamaPlugin } from './provider/ollama.mjs';
import { OpenAIPlugin } from './provider/openai.mjs';
import { OpenAIContextCapsPlugin } from './provider/openai-context-caps.mjs';
import { OpenRouterPlugin } from './provider/openrouter.mjs';
import { SnowflakeCortexPlugin } from './provider/snowflake-cortex.mjs';
import { OpencodePlugin } from './provider/opencode.mjs';
import { PoePlugin } from './provider/poe.mjs';
import { PromptCacheKeyPlugin } from './provider/prompt-cache-key.mjs';
import { SapAICorePlugin } from './provider/sap-ai-core.mjs';
import { VLLMPlugin } from './provider/vllm.mjs';
import { XAIPlugin } from './provider/xai.mjs';

const ProviderPlugins = [
  AmazonBedrockPlugin,
  AzurePlugin,
  CerebrasPlugin,
  ChatGPTPlugin,
  CloudflareAIGatewayPlugin,
  CloudflareWorkersAIPlugin,
  DatabricksPlugin,
  DigitalOceanPlugin,
  GithubCopilotPlugin,
  GitLabPlugin,
  GoogleAIPlanPlugin,
  GoogleVertexPlugin,
  KiloPlugin,
  LLMGatewayPlugin,
  LMStudioPlugin,
  ModalPlugin,
  NeonPlugin,
  NvidiaPlugin,
  OllamaPlugin,
  OpencodePlugin,
  SnowflakeCortexPlugin,
  OpenAIPlugin,
  OpenAIContextCapsPlugin,
  OpenRouterPlugin,
  PoePlugin,
  PromptCacheKeyPlugin,
  SapAICorePlugin,
  VLLMPlugin,
  XAIPlugin,
  ZenmuxPlugin,
  ClaudeAgentPlugin
];

export { ProviderPlugins };
