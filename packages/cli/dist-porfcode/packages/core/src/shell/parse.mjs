import * as ShellParse from "./parse.mjs";
import Se__default from 'fs';
import os__default from 'os';
import path__default from 'path';
import { scanPowerShell, scan as scan$1 } from './scan.mjs';
import { ps, name } from './select.mjs';
import { match } from '../util/wildcard.mjs';
import { gen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { TaggedError, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { try as try_, isSuccess } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

const CWD = /* @__PURE__ */ new Set(["cd", "chdir", "popd", "pushd", "push-location", "set-location"]);
const POWERSHELL_LITERAL_FLAG_RE = /^-(?:lp|l(?:i(?:t(?:e(?:r(?:a(?:l(?:p(?:a(?:t(?:h)?)?)?)?)?)?)?)?)?)?|psp(?:a(?:t(?:h)?)?)?):?$/i;
const POWERSHELL_STACK_FLAG_RE = /^-(?:stack(?:name|nam|na|n)?|st):?$/i;
class OpaqueError extends TaggedError()("ShellParse.OpaqueError", {
  reason: String
}) {
  get message() {
    return `Portable shell scanner cannot analyze command: ${this.reason}`;
  }
}
const TWO_WORD = /* @__PURE__ */ new Set([
  "bazel",
  "brew",
  "bun",
  "cargo",
  "cdk",
  "cf",
  "cmake",
  "composer",
  "consul",
  "crictl",
  "deno",
  "docker",
  "eksctl",
  "firebase",
  "flyctl",
  "git",
  "go",
  "gradle",
  "helm",
  "heroku",
  "hugo",
  "ip",
  "kind",
  "kubectl",
  "kustomize",
  "make",
  "mc",
  "minikube",
  "mongosh",
  "mysql",
  "mvn",
  "ng",
  "npm",
  "npx",
  "nvm",
  "nx",
  "openssl",
  "pip",
  "pipenv",
  "pnpm",
  "poetry",
  "podman",
  "psql",
  "pulumi",
  "python",
  "pyenv",
  "rake",
  "rbenv",
  "redis-cli",
  "rustup",
  "serverless",
  "skaffold",
  "sls",
  "sst",
  "swift",
  "systemctl",
  "terraform",
  "tmux",
  "turbo",
  "ufw",
  "vault",
  "vercel",
  "volta",
  "wp",
  "yarn"
]);
const THREE_WORD = /* @__PURE__ */ new Set(["aws", "az", "doctl", "gcloud", "gh", "sfdx"]);
const THREE_PAIR = /* @__PURE__ */ new Set([
  "bun run",
  "bun x",
  "cargo add",
  "cargo run",
  "consul kv",
  "deno task",
  "docker builder",
  "docker compose",
  "docker container",
  "docker image",
  "docker network",
  "docker volume",
  "eksctl create",
  "git config",
  "git remote",
  "git stash",
  "ip addr",
  "ip link",
  "ip netns",
  "ip route",
  "kind create",
  "kubectl kustomize",
  "kubectl rollout",
  "mc admin",
  "npm exec",
  "npm init",
  "npm run",
  "npm view",
  "openssl req",
  "openssl x509",
  "pnpm dlx",
  "pnpm exec",
  "pnpm run",
  "podman container",
  "podman image",
  "pulumi stack",
  "terraform workspace",
  "vault auth",
  "vault kv",
  "yarn dlx",
  "yarn run"
]);
function scan(command, shell, cwd, options = {}) {
  const home = options.home === null ? void 0 : options.home ?? os__default.homedir();
  const rules = options.path ?? path__default;
  return gen(function* () {
    const powershell = ps(shell);
    const shellName = name(shell);
    const scanned = powershell ? scanPowerShell(command) : scan$1(command, shellName === "bash" || shellName === "zsh" ? shellName : "posix");
    if (scanned.kind === "opaque") return yield* new OpaqueError({ reason: scanned.reason });
    const output = { commands: [], directories: [] };
    for (const item of scanned.commands) {
      if (item.declaration) continue;
      if (item.redirectPrefixEnd !== void 0) {
        const head = item.resource.slice(0, item.redirectPrefixEnd);
        const next = item.resource[item.redirectPrefixEnd];
        const separator = next === "	" || next === "\n" ? next : " ";
        output.commands.push({ resource: item.resource, save: `${head}${separator}*` });
        continue;
      }
      const words = item.redirectWordCount === void 0 ? item.rawWords : item.rawWords.slice(0, item.redirectWordCount);
      if (powershell && item.statementHead && /^foreach(?:-|$)/i.test(words[0] ?? "") && words.length > 1 && words.slice(1).every((word) => word.startsWith("{")))
        continue;
      const parts = powershell ? words.flatMap((raw, index) => {
        const text = !raw.includes("`$") && /['"`]/.test(raw) ? item.words[index] ?? raw : raw.replaceAll("`$", "\0");
        if (!/^-[A-Za-z_?][\w?-]*(?::|$)/.test(raw)) return [{ type: "word", text, raw }];
        const colon = text.indexOf(":");
        if (colon >= 0) {
          const rawColon = raw.indexOf(":");
          return colon + 1 < text.length ? [
            { type: "command_parameter", text: text.slice(0, colon), raw: raw.slice(0, rawColon) },
            { type: "word", text: text.slice(colon + 1), raw: rawColon >= 0 ? raw.slice(rawColon + 1) : raw }
          ] : [{ type: "command_parameter", text: text.slice(0, colon), raw }];
        }
        return [{ type: "command_parameter", text, raw }];
      }) : item.rawWords.map((raw, index) => {
        const word = item.words[index] ?? raw;
        return {
          type: "word",
          text: isStaticBashWord(raw) ? word.replaceAll("$", "\0") : "$",
          raw,
          unquotedTilde: raw.startsWith("~")
        };
      });
      const directoryCommand = unwrapDirectoryCommand(powershell ? words : item.rawWords, parts, powershell);
      if (directoryCommand) {
        const resolved = directoryArgs(directoryCommand, powershell, cwd, shell, home, rules);
        output.directories.push(...resolved.directories);
        if (directoryCommand === parts && resolved.complete) continue;
      }
      const selected = prefix(words);
      const conventional = `${selected.join(" ")} *`;
      const end = item.wordEnds?.[selected.length - 1];
      const save = !powershell || end === void 0 || match(item.resource, conventional) ? conventional : item.resource[end] === "(" ? `${item.resource.slice(0, end)}(*` : (() => {
        const boundary = item.wordEnds?.find(
          (value) => value >= end && (value >= item.resource.length || /\s/.test(item.resource[value]))
        ) ?? end;
        const separator = /^\s+(?:`(?:\r\n|\r|\n)\s*)?/.exec(item.resource.slice(boundary))?.[0];
        return `${item.resource.slice(0, boundary)}${separator ?? " "}*`;
      })();
      output.commands.push({
        resource: item.resource,
        save
      });
    }
    return output;
  });
}
function unwrapDirectoryCommand(rawWords, parts, powershell) {
  const head = powershell ? rawWords[0]?.toLowerCase() : rawWords[0];
  if (CWD.has(head ?? "")) return parts;
  if (powershell) return;
  let index = 0;
  while (rawWords[index] === "builtin" || rawWords[index] === "command") {
    const wrapper = rawWords[index];
    index++;
    while (rawWords[index]?.startsWith("-")) {
      const flag = rawWords[index];
      index++;
      if (flag === "--") break;
      if (wrapper === "command" && /^-[p]*[vV]/.test(flag)) return;
    }
  }
  return index > 0 && CWD.has(rawWords[index] ?? "") ? parts.slice(index) : void 0;
}
function isStaticBashWord(raw) {
  let quote;
  let segmentStarted = false;
  let segmentLeadingDot = false;
  let segmentGlob = false;
  let hasAnsiEscape = false;
  let hasUnquotedGlob = false;
  const braces = [];
  const recordChar = (char, unquotedGlob = false) => {
    if (unquotedGlob) hasUnquotedGlob = true;
    if (hasAnsiEscape && hasUnquotedGlob) return false;
    if (char === "/") {
      segmentStarted = false;
      segmentLeadingDot = false;
      segmentGlob = false;
      return true;
    }
    if (!segmentStarted) {
      segmentStarted = true;
      segmentLeadingDot = char === ".";
    }
    if (unquotedGlob) segmentGlob = true;
    return !(segmentLeadingDot && segmentGlob);
  };
  for (let index = 0; index < raw.length; index++) {
    const char = raw[index];
    const next = raw[index + 1] ?? "";
    if (quote === "'") {
      if (char === "'") {
        quote = void 0;
        continue;
      }
      if (!recordChar(char)) return false;
      continue;
    }
    if (quote === "$'") {
      if (char === "\\") {
        hasAnsiEscape = true;
        if (hasUnquotedGlob) return false;
        index++;
        continue;
      }
      if (char === "'") {
        quote = void 0;
        continue;
      }
      if (!recordChar(char)) return false;
      continue;
    }
    if (quote === '"') {
      if (char === "\\" && '$`"\\\n'.includes(next)) {
        index++;
        if (next !== "\n" && !recordChar(next)) return false;
        continue;
      }
      if (char === '"') {
        quote = void 0;
        continue;
      }
      if (char === "`" || char === "$" && (/[A-Za-z_0-9@*#?$!({[-]/.test(next) || raw.startsWith("\\\n", index + 1)))
        return false;
      if (!recordChar(char)) return false;
      continue;
    }
    if (char === "\\") {
      index++;
      if (next !== "\n" && !recordChar(next)) return false;
      continue;
    }
    if (char === "'") {
      quote = "'";
      continue;
    }
    if (char === '"') {
      quote = '"';
      continue;
    }
    if (char === "$" && next === "'") {
      quote = "$'";
      index++;
      continue;
    }
    if (char === "$" && next === '"') {
      quote = '"';
      index++;
      continue;
    }
    if (char === "`" || (char === "<" || char === ">" || char === "=") && next === "(" || char === "$" && (/[A-Za-z_0-9@*#?$!({[-]/.test(next) || raw.startsWith("\\\n", index + 1)))
      return false;
    if (char === "{") {
      braces.push(false);
      if (!recordChar(char)) return false;
      continue;
    }
    if (braces.length > 0 && (char === "," || char === "." && next === ".")) {
      braces[braces.length - 1] = true;
    }
    if (char === "}" && braces.length > 0) {
      if (braces.pop()) return false;
      if (!recordChar(char)) return false;
      continue;
    }
    if (!recordChar(char, char === "*" || char === "?" || char === "[")) return false;
  }
  return quote === void 0;
}
function hasPowerShellDotWildcard(raw) {
  let quote;
  let segmentStarted = false;
  let segmentLeadingDot = false;
  let segmentGlob = false;
  let hasQuoteEscape = false;
  let hasUnquotedGlob = false;
  const recordChar = (char, unquotedGlob = false) => {
    if (unquotedGlob) hasUnquotedGlob = true;
    if (hasQuoteEscape && hasUnquotedGlob) return true;
    if (char === "/" || char === "\\") {
      segmentStarted = false;
      segmentLeadingDot = false;
      segmentGlob = false;
      return false;
    }
    if (!segmentStarted) {
      segmentStarted = true;
      segmentLeadingDot = char === ".";
    }
    if (unquotedGlob) segmentGlob = true;
    return segmentLeadingDot && segmentGlob;
  };
  for (let index = 0; index < raw.length; index++) {
    const char = raw[index];
    const next = raw[index + 1] ?? "";
    if (quote === "'") {
      if (char === "'" && next === "'") {
        index++;
        if (recordChar("'")) return true;
        continue;
      }
      if (char === "'") {
        quote = void 0;
        continue;
      }
      if (recordChar(char)) return true;
      continue;
    }
    if (quote === '"') {
      if (char === "`") {
        hasQuoteEscape = true;
        if (hasUnquotedGlob) return true;
        index++;
        continue;
      }
      if (char === '"' && next === '"') {
        index++;
        if (recordChar('"')) return true;
        continue;
      }
      if (char === '"') {
        quote = void 0;
        continue;
      }
      if (recordChar(char)) return true;
      continue;
    }
    if (char === "`") {
      index++;
      if (recordChar(next)) return true;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (recordChar(char, char === "*" || char === "?" || char === "[")) return true;
  }
  return false;
}
function directoryArgs(command, powershell, cwd, shell, home, rules) {
  const head = command[0]?.text.toLowerCase() ?? "";
  if (head === "popd" || head === "pop-location") return { directories: [], complete: false };
  if (!powershell) {
    let endOfOptions = false;
    const operands = command.slice(1).filter((part) => {
      if (endOfOptions) return true;
      if (part.text === "--") {
        endOfOptions = true;
        return false;
      }
      if (part.text === "-") return true;
      return !part.text.startsWith("-");
    });
    if (operands.length === 0) return { directories: [], complete: false };
    const resolved = operands.map(
      (part) => part.text === "-" ? void 0 : directoryArgument(part.text, false, cwd, shell, part.unquotedTilde ?? false, home, rules)
    );
    const directories2 = resolved.filter((item) => item !== void 0);
    return { directories: directories2, complete: directories2.length === operands.length };
  }
  const directories = [];
  let pathFlag = false;
  let literalFlag = false;
  let endOfParameters = false;
  let sawOperand = false;
  let complete = true;
  for (const part of command.slice(1)) {
    if (!endOfParameters && part.text === "--") {
      endOfParameters = true;
      continue;
    }
    if (pathFlag) {
      sawOperand = true;
      const value2 = !literalFlag && (hasPowerShellDotWildcard(part.raw) || part.text === "-" || part.text === "+") ? void 0 : directoryArgument(part.text, true, cwd, shell, false, home, rules);
      if (value2) directories.push(value2);
      if (!value2) complete = false;
      pathFlag = false;
      literalFlag = false;
      continue;
    }
    if (!endOfParameters && part.type === "command_parameter") {
      if (POWERSHELL_STACK_FLAG_RE.test(part.text)) {
        complete = false;
        return { directories, complete };
      }
      literalFlag = POWERSHELL_LITERAL_FLAG_RE.test(part.text);
      pathFlag = literalFlag || /^-p(?:ath|at|a)?:?$/i.test(part.text);
      continue;
    }
    sawOperand = true;
    const value = hasPowerShellDotWildcard(part.raw) || !endOfParameters && (part.raw === "-" || part.raw === "+") ? void 0 : directoryArgument(part.text, true, cwd, shell, false, home, rules);
    if (value) directories.push(value);
    if (!value) complete = false;
  }
  return { directories, complete: sawOperand && complete };
}
function directoryArgument(value, powershell, cwd, shell, unquotedTilde, home, rules) {
  if (!powershell) return expandKnownDirectory(value, false, cwd, unquotedTilde, home, rules);
  const quote = value[0];
  const text = (quote === '"' || quote === "'") && value.at(-1) === quote ? value.slice(1, -1) : value;
  if (home === void 0)
    return expandKnownDirectory(
      text.replace(/\$(?:\{PWD\}|PWD(?=$|[\\/]))/gi, () => cwd),
      true,
      cwd,
      false,
      home,
      rules
    );
  return expandKnownDirectory(
    text.replace(/\$\{env:([^}]+)\}/gi, (_, key) => environment(key) ?? "").replace(/\$env:([A-Za-z_][A-Za-z0-9_]*)/gi, (_, key) => environment(key) ?? "").replace(/\$(?:\{(HOME|PWD|PSHOME)\}|(HOME|PWD|PSHOME)(?=$|[\\/]))/gi, (_, braced, bare) => {
      const key = (braced ?? bare ?? "").toUpperCase();
      if (key === "HOME") return home;
      if (key === "PWD") return cwd;
      return rules.dirname(shell);
    }),
    true,
    cwd,
    false,
    home,
    rules
  );
}
function expandKnownDirectory(value, powershell, cwd, unquotedTilde, home, rules) {
  if (value.includes("$") || value.includes("`") || powershell && value.startsWith("(")) return;
  const resolved = value.replaceAll("\0", "$");
  const windows = rules === path__default.win32;
  if (resolved.startsWith("~")) {
    if (home === void 0) return unquotedTilde || powershell ? resolved : `./${resolved}`;
    if (resolved === "~") return home;
    if (resolved.startsWith("~/") || windows && resolved.startsWith("~\\")) return rules.join(home, resolved.slice(2));
  }
  if (unquotedTilde && !windows) {
    if (resolved === "~+") return cwd;
    if (resolved.startsWith("~+/")) return rules.join(cwd, resolved.slice(3));
    if (/^~(?:[-+](?:\d+)?|\d+)(?=$|\/)/.test(resolved)) return;
    const userMatch = /^~([A-Za-z_][A-Za-z0-9._-]*)(?=$|\/)/.exec(resolved);
    if (userMatch) {
      const user = userMatch[1];
      const userHome = resolveUserHome(user);
      if (!userHome) return;
      return rules.join(userHome, resolved.slice(user.length + 1));
    }
  }
  return resolved;
}
let cachedPasswdHomes;
function passwdHomes() {
  if (cachedPasswdHomes) return cachedPasswdHomes;
  const content = try_(() => Se__default.readFileSync("/etc/passwd", "utf8"));
  const entries = isSuccess(content) ? content.success.split("\n").flatMap((line) => {
    if (!line || line.startsWith("#")) return [];
    const fields = line.split(":");
    const name = fields[0];
    const home = fields[5];
    return name && home ? [[name, home]] : [];
  }) : [];
  cachedPasswdHomes = new Map(entries);
  return cachedPasswdHomes;
}
function resolveUserHome(user) {
  const current = try_(() => os__default.userInfo());
  if (isSuccess(current) && current.success.username === user && current.success.homedir) {
    return current.success.homedir;
  }
  const fromPasswd = passwdHomes().get(user);
  if (fromPasswd) return fromPasswd;
  if (process.platform === "darwin") {
    const candidate = path__default.join("/Users", user);
    const exists = try_(() => Se__default.statSync(candidate).isDirectory());
    if (isSuccess(exists) && exists.success) return candidate;
  }
}
function environment(key) {
  if (process.platform !== "win32") return process.env[key];
  const name = Object.keys(process.env).find((item) => item.toLowerCase() === key.toLowerCase());
  return name ? process.env[name] : void 0;
}
function prefix(tokens) {
  const head = tokens[0] ?? "";
  if (tokens.length > 1 && THREE_PAIR.has(`${head} ${tokens[1]}`)) return tokens.slice(0, 3);
  if (THREE_WORD.has(head)) return tokens.slice(0, 3);
  return TWO_WORD.has(head) ? tokens.slice(0, 2) : tokens.slice(0, 1);
}

export { OpaqueError, scan };
