import * as EnvironmentPath from "./path.mjs";
import { NotFound, Name } from '../machine/machines.mjs';
import { isID } from '../workspace.mjs';
import '../../../util/src/process.mjs';
import './files.mjs';
import { ID, localID } from './environment.mjs';
import { fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { TaggedError, optionalKey, Boolean, is } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class NotAbsolute extends TaggedError()("Machine.NotAbsolute", {
  machine: ID,
  /** The machine runs Windows, where an absolute path starts at a drive. */
  windows: optionalKey(Boolean)
}) {
  get message() {
    const absolute = this.windows ? `${this.machine}:C:\\…` : `${this.machine}:/…`;
    return `Machine paths are absolute or start with ~/: write ${absolute} or ${this.machine}:~/… (for a local folder with that name, start with ./)`;
  }
}
const isReservedPrefix = (name) => name === localID || isID(name);
const isEnvironmentPrefix = (name) => isReservedPrefix(name) || is(Name)(name);
const MACHINE_LIKE_PREFIX = /^[A-Za-z][A-Za-z0-9._-]{1,62}$/;
const ROOTED_REST = /^(?:\/(?!\/)|~|[A-Za-z]:[\\/]|\\)/;
const split = (text) => {
  const colon = text.indexOf(":");
  if (colon <= 0) return;
  const environment = text.slice(0, colon);
  if (!isEnvironmentPrefix(environment)) return;
  return { environment: ID.make(environment), path: text.slice(colon + 1) };
};
const rooted = (named) => named.path.startsWith("/") || named.path.startsWith("~") || is(Name)(named.environment) && /^(?:[A-Za-z]:[\\/]|\\)/.test(named.path) || named.environment === localID && process.platform === "win32" && /^(?:[A-Za-z]:[\\/]|\\\\)/.test(named.path);
const parse = (text) => {
  const named = split(text);
  if (!named || !rooted(named) || named.path.startsWith("//")) return;
  return named;
};
const typed = fnUntraced(function* (text, has) {
  const parsed = parse(text);
  if (parsed) return parsed;
  const named = split(text);
  if (named) {
    if (rooted(named)) return;
    if (yield* has(named.environment)) return yield* new NotAbsolute({ machine: named.environment });
    return;
  }
  const colon = text.indexOf(":");
  if (colon <= 1) return;
  const prefix = text.slice(0, colon);
  const rest = text.slice(colon + 1);
  if (MACHINE_LIKE_PREFIX.test(prefix) && ROOTED_REST.test(rest))
    return yield* new NotFound({ machine: ID.make(prefix) });
});
const format = (environment, path) => `${environment}:${path}`;
const local = (path, options) => {
  const parsed = parse(path);
  if (!parsed) return path;
  if (options?.reservedOnly && !isReservedPrefix(parsed.environment)) return path;
  return `./${path}`;
};

export { NotAbsolute, format, local, parse, typed };
