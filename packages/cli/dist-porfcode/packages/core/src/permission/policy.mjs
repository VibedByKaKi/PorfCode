import * as PermissionPolicy from "./policy.mjs";
import { match } from '../util/wildcard.mjs';

const pathActions = ["external_directory", "read", "edit"];
function ignoresCase(action, resource) {
  if (!pathActions.some((item) => item === action)) return false;
  return process.platform === "darwin" || process.platform === "win32" || resource !== void 0 && WINDOWS_PATH.test(resource);
}
const WINDOWS_PATH = /^(?:[a-z][a-z0-9-]{1,62}:)?(?:[A-Za-z]:[\\/]|\/\/|\\\\)/;
function isUniversalPattern(pattern) {
  return /^\*+(?: \*)?$/.test(pattern);
}
const empty = { _tag: "rules", rules: [] };
function isEmpty(policy) {
  return policy._tag === "rules" && policy.rules.length === 0;
}
function fromRules(...rulesets) {
  return { _tag: "rules", rules: rulesets.flat() };
}
function override(base, ...rulesets) {
  const next = rulesets.flat();
  if (next.length === 0) return base;
  if (base._tag === "rules") return { _tag: "rules", rules: [...base.rules, ...next] };
  return { _tag: "override", base, next };
}
function fallback(base, secondary) {
  if (isEmpty(base)) return secondary;
  if (isEmpty(secondary)) return base;
  return { _tag: "fallback", base, secondary };
}
function matchLast(rules, action, resource) {
  const ignoreCase = ignoresCase(action, resource);
  return rules.findLast(
    (rule) => match(action, rule.action) && match(resource, rule.resource, ignoreCase)
  );
}
function evaluateRule(policy, action, resource) {
  switch (policy._tag) {
    case "rules":
      return matchLast(policy.rules, action, resource);
    case "override":
      return matchLast(policy.next, action, resource) ?? evaluateRule(policy.base, action, resource);
    case "fallback": {
      const primary = evaluateRule(policy.base, action, resource);
      if (primary !== void 0 && primary.effect !== "ask") return primary;
      return evaluateRule(policy.secondary, action, resource) ?? primary;
    }
  }
}
function evaluate(policy, action, resource) {
  return evaluateRule(policy, action, resource) ?? { action, resource: "*", effect: "ask" };
}
function evaluateAll(policy, action, resources) {
  const effects = resources.map((resource) => evaluate(policy, action, resource).effect);
  if (effects.includes("deny")) return "deny";
  if (effects.includes("ask")) return "ask";
  return "allow";
}
function foldReachable(initial, rules, action) {
  const reachable = new Set(initial);
  for (const rule of rules) {
    if (!match(action, rule.action)) continue;
    if (isUniversalPattern(rule.resource)) {
      reachable.clear();
      reachable.add(rule.effect);
      continue;
    }
    reachable.add(rule.effect);
  }
  return reachable;
}
function reachableEffects(policy, action) {
  switch (policy._tag) {
    case "rules":
      return foldReachable(/* @__PURE__ */ new Set(["ask"]), policy.rules, action);
    case "override":
      return foldReachable(reachableEffects(policy.base, action), policy.next, action);
    case "fallback": {
      const base = reachableEffects(policy.base, action);
      if (!base.has("ask")) return base;
      const result = new Set(base);
      result.delete("ask");
      for (const effect of reachableEffects(policy.secondary, action)) result.add(effect);
      return result;
    }
  }
}
function isActionDenied(policy, action) {
  const effects = reachableEffects(policy, action);
  return effects.size === 1 && effects.has("deny");
}
function hasDeny(policy, action) {
  return reachableEffects(policy, action).has("deny");
}
function relevant(policy, action) {
  switch (policy._tag) {
    case "rules":
      return policy.rules.filter((rule) => match(action, rule.action));
    case "override":
      return [...relevant(policy.base, action), ...policy.next.filter((rule) => match(action, rule.action))];
    case "fallback": {
      const base = relevant(policy.base, action);
      if (!reachableEffects(policy.base, action).has("ask")) return base;
      return [...relevant(policy.secondary, action), ...base];
    }
  }
}
function liveScoped(initial, rules, action) {
  return rules.reduce(
    (acc, rule) => {
      if (!match(action, rule.action)) return acc;
      if (isUniversalPattern(rule.resource)) return [];
      acc.push(rule);
      return acc;
    },
    [...initial]
  );
}
function scopedRules(policy, action) {
  switch (policy._tag) {
    case "rules":
      return liveScoped([], policy.rules, action);
    case "override":
      return liveScoped(scopedRules(policy.base, action), policy.next, action);
    case "fallback": {
      const base = scopedRules(policy.base, action);
      if (!reachableEffects(policy.base, action).has("ask")) return base;
      return [...scopedRules(policy.secondary, action), ...base];
    }
  }
}

export { empty, evaluate, evaluateAll, fallback, fromRules, hasDeny, ignoresCase, isActionDenied, isUniversalPattern, override, pathActions, reachableEffects, relevant, scopedRules };
