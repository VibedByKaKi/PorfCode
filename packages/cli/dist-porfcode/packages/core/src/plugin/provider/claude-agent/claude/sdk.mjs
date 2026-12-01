import * as ClaudeSDK from "./sdk.mjs";
const importSdk = () => import('./agent-sdk.mjs');
let sdk;
function load() {
  sdk ??= importSdk().catch((cause) => {
    sdk = void 0;
    throw new Error("Claude Agent SDK isn't installed. Install @anthropic-ai/claude-agent-sdk to use Claude Agent.", {
      cause
    });
  });
  return sdk;
}

export { load };
