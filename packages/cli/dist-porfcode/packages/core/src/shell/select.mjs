import * as ShellSelect from "./select.mjs";
import path__default from 'path';
import { readFile } from 'fs/promises';
import { statSync } from 'fs';
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { node as node$1, Service as Service$2 } from '../../../util/src/global.mjs';
import { node as node$2, Service as Service$3, ephemeral } from '../bus.mjs';
import { create, changes } from '../state.mjs';
import { isAppExecutionAlias, which } from '../util/which.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, promise, sync, asVoid } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, optional, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const META = {
  bash: { login: true },
  dash: { login: true },
  fish: { deny: true, login: true },
  ksh: { login: true },
  nu: { deny: true },
  powershell: { ps: true },
  pwsh: { ps: true },
  sh: { login: true },
  zsh: { login: true }
};
Struct({
  gitbash: optional(String)
});
class Service extends Service$1()("@opencode/ShellSelect") {
}
const Event = {
  /** The configured shell changed, so whatever names the shell can refresh. */
  Updated: ephemeral({ type: "shell-select.updated", schema: {} })
};
function stat(file) {
  return statSync(file, { throwIfNoEntry: false }) ?? void 0;
}
function findExecutable(name2, bin) {
  return which(name2, void 0, bin);
}
function full(file, options, bin) {
  if (process.platform !== "win32") return file;
  const shell = FSUtil.windowsPath(file);
  if (path__default.win32.dirname(shell) !== ".") {
    if (shell.startsWith("/") && name(shell) === "bash") return gitbash(options, bin) || shell;
    return shell;
  }
  if (name(shell) === "bash") return gitbash(options, bin) || findExecutable(shell, bin) || shell;
  return findExecutable(shell, bin) || shell;
}
function meta(file) {
  return META[name(file)];
}
function compatible(file) {
  return meta(file)?.deny !== true;
}
function rooted(file) {
  return path__default.isAbsolute(FSUtil.windowsPath(file));
}
function executable(file, options, bin) {
  const shell = full(file, options, bin);
  if (rooted(shell)) {
    if (isAppExecutionAlias(shell) || stat(shell)?.isFile()) return shell;
    return;
  }
  return findExecutable(shell, bin) ?? void 0;
}
function win(options, bin) {
  return Array.from(
    new Set(
      [
        findExecutable("pwsh", bin),
        findExecutable("powershell", bin),
        gitbash(options, bin),
        process.env.COMSPEC || "cmd.exe"
      ].filter((item) => Boolean(item)).map((file) => full(file, options, bin))
    )
  );
}
async function unix() {
  const text = await readFile("/etc/shells", "utf8").catch(() => "");
  if (text) return Array.from(new Set(text.split("\n").filter((line) => line.trim() && !line.startsWith("#"))));
  return ["/bin/bash", "/bin/zsh", "/bin/sh"];
}
function select(file, options, opts, bin) {
  if (file && (!opts?.compatible || compatible(file))) {
    const shell = executable(file, options, bin);
    if (shell) return shell;
  }
  if (process.platform === "win32") return win(options, bin)[0];
  return fallback(bin);
}
function gitbash(options, bin) {
  if (process.platform !== "win32") return;
  if (options?.gitbash) return options.gitbash;
  const git = findExecutable("git", bin);
  if (!git) return;
  const file = path__default.join(git, "..", "..", "bin", "bash.exe");
  if (stat(file)?.size) return file;
}
function fallback(bin) {
  if (process.platform === "darwin") return "/bin/zsh";
  const bash = findExecutable("bash", bin);
  if (bash) return bash;
  return "/bin/sh";
}
function name(file) {
  if (process.platform === "win32" || /^[A-Za-z]:[\\/]|\\|\.exe$/i.test(file))
    return path__default.win32.parse(FSUtil.windowsPath(file)).name.toLowerCase();
  return path__default.basename(file).toLowerCase();
}
function login(file) {
  return meta(file)?.login === true;
}
function ps(file) {
  return meta(file)?.ps === true;
}
function info(file, options, bin) {
  const item = full(file, options, bin);
  const n = name(item);
  return {
    path: item,
    name: executable(n, options, bin) ? n : item,
    acceptable: compatible(item)
  };
}
function args(file, command) {
  const n = name(file);
  if (n === "cmd") return ["/c", command];
  if (ps(file)) return ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", command];
  if (n === "zsh") return ["+o", "nomatch", "-c", command];
  return ["-c", command];
}
function environment(bin, filter) {
  return select(process.env.SHELL, void 0, filter, bin);
}
let defaultConfigured;
let defaultCompatible;
function resolve(input, configShell, options, bin) {
  const filter = input.priority === "compat" ? { compatible: true } : void 0;
  if (configShell) return select(configShell, options, filter, bin);
  if (options?.gitbash) return select(process.env.SHELL, options, filter, bin);
  const cached = input.priority === "compat" ? defaultCompatible : defaultConfigured;
  if (cached && cached.bin === bin) return cached.value;
  const value = environment(bin, filter);
  if (input.priority === "compat") defaultCompatible = { bin, value };
  if (input.priority === "config") defaultConfigured = { bin, value };
  return value;
}
resolve.reset = () => {
  defaultConfigured = void 0;
  defaultCompatible = void 0;
};
async function list(options, bin) {
  const shells = process.platform === "win32" ? win(options, bin) : await unix();
  return shells.filter((shell) => executable(shell, options, bin)).map((shell) => info(shell, options, bin));
}
const layer = (options) => effect(
  Service,
  gen(function* () {
    const global$1 = yield* Service$2;
    const bus = yield* Service$3;
    const state = create({
      name: "shell-select",
      initial: () => ({}),
      notify: changes(
        (data) => data.shell ?? null,
        () => bus.publish(Event.Updated, {}).pipe(asVoid)
      ),
      editor: (editor) => ({
        configure: (shell) => {
          editor.shell = shell;
        }
      })
    });
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      resolve: (input) => sync(() => resolve(input, state.get().shell, options, global$1.bin)),
      list: () => promise(() => list(options, global$1.bin))
    });
  })
);
function configured(options) {
  return makeLocationNode({ service: Service, layer: layer(options), deps: [node$1, node$2] });
}
const node = configured();

export { Event, Service, args, configured, environment, gitbash, list, login, name, node, ps, resolve };
