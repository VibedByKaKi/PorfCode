import { void as void_, logWarning } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const newBreakpoints = (cap) => ({ remaining: cap, dropped: 0 });
const take = (breakpoints) => {
  if (breakpoints.remaining <= 0) {
    breakpoints.dropped += 1;
    return false;
  }
  breakpoints.remaining -= 1;
  return true;
};
const warnDropped = (breakpoints, protocol, cap) => breakpoints.dropped === 0 ? void_ : logWarning(
  `${protocol}: dropped ${breakpoints.dropped} cache breakpoint(s); the API allows at most ${cap} per request.`
);
const cacheControl = () => {
  const breakpoints = newBreakpoints(4);
  return (cache) => {
    if (cache === void 0 || !take(breakpoints)) return void 0;
    return { type: "ephemeral", ttl: cache.ttl };
  };
};
const openAIRequestTTL = (ttl) => {
  if (ttl === void 0) return {};
  if (ttl === "24h") return { prompt_cache_retention: ttl };
  return { prompt_cache_options: { ttl } };
};

export { cacheControl, newBreakpoints, openAIRequestTTL, take, warnDropped };
