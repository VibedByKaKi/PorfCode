import * as FlagResolve from "./resolve.mjs";
import { wildcard, registry, localOnly, optInOnly } from '../../../schema/src/config/flag.mjs';
import { Reference } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Record.mjs';

const Overrides = Reference("@opencode/Flag/Overrides", {
  defaultValue: () => process.env.OPENCODE_FLAGS
});
const onByDefault = (channel) => channel === "local" || channel === "dev";
function resolve(input) {
  const env = new Map(
    (input.overrides ?? "").split(",").map((item) => item.trim()).filter(Boolean).map((item) => item.startsWith("-") ? [item.slice(1), false] : [item, true])
  );
  const all = env.get(wildcard) === true;
  const experimental = input.entries.findLast(
    (entry) => entry.type === "document" && entry.info.experimental !== void 0
  )?.info.experimental;
  const allFlags = input.entries.findLast(
    (entry) => entry.type === "document" && entry.info.experimental?.all_flags !== void 0
  )?.info.experimental?.all_flags === true;
  return map(registry, (_, key) => {
    if (localOnly.has(key) && !onByDefault(input.channel)) return { enabled: false, source: "default" };
    const optInOnly$1 = optInOnly.has(key);
    const override = env.get(key) ?? (all && !optInOnly$1 ? true : void 0);
    const configured = experimental?.[key] ?? (allFlags && !optInOnly$1 ? true : void 0);
    const [enabled, source] = override !== void 0 ? [override, "env"] : configured !== void 0 ? [configured, "config"] : [!optInOnly$1 && onByDefault(input.channel), "default"];
    return { enabled, source };
  });
}

export { Overrides, resolve };
