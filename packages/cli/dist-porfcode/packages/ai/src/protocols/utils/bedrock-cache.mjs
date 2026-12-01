import * as BedrockCache from "./bedrock-cache.mjs";
import '../../schema/ids.mjs';
import { CacheTTL } from '../../schema/options.mjs';
import '../../schema/messages.mjs';
import '../../schema/events.mjs';
import '../../schema/errors.mjs';
import { take, newBreakpoints } from './cache.mjs';
import { Struct, optional, tag } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const CachePointBlock = Struct({
  cachePoint: Struct({
    type: tag("default"),
    ttl: optional(CacheTTL)
  })
});
const LEGACY_CLAUDE = ["anthropic.claude-instant", "anthropic.claude-v1", "anthropic.claude-v2", "anthropic.claude-3-"];
const CLAUDE_5M = [
  "anthropic.claude-3-5-sonnet-20241022-v2:0",
  "anthropic.claude-3-5-haiku-20241022-v1:0",
  "anthropic.claude-3-7-sonnet-20250219-v1:0",
  "anthropic.claude-sonnet-4-20250514-v1:0",
  "anthropic.claude-opus-4-20250514-v1:0",
  "anthropic.claude-opus-4-1-20250805-v1:0"
];
const BEDROCK_BREAKPOINT_CAP = 4;
const breakpoints = (model) => {
  const short = CLAUDE_5M.some((id) => model.id.includes(id));
  return {
    ...newBreakpoints(BEDROCK_BREAKPOINT_CAP),
    // An explicit Anthropic cache format opts opaque IDs such as application inference profile ARNs in.
    // Assume modern Claude releases retain caching support; older generations need an explicit exception.
    // Other model families use implicit caching where available.
    supported: model.compatibility?.cacheFormat === "anthropic" || model.id.includes("anthropic.claude-") && (short || !LEGACY_CLAUDE.some((id) => model.id.includes(id))),
    ttl1h: !short
  };
};
const block = (breakpoints2, cache) => {
  if (!breakpoints2.supported) return void 0;
  if (cache?.type !== "ephemeral" && cache?.type !== "persistent") return void 0;
  if (!take(breakpoints2)) return void 0;
  const ttl = cache.ttl === "1h" && !breakpoints2.ttl1h ? void 0 : cache.ttl;
  return { cachePoint: { type: "default", ...ttl === void 0 ? {} : { ttl } } };
};

export { BEDROCK_BREAKPOINT_CAP, CachePointBlock, block, breakpoints };
