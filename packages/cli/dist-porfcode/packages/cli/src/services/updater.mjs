import * as Updater from "./updater.mjs";
import { Service as Service$2 } from '../../../util/src/global.mjs';
import { Service as Service$3, AppProcessError } from '../../../util/src/process.mjs';
import { EffectFlock } from '../../../util/src/effect-flock.mjs';
import { OPENCODE_ARTIFACT as artifact, OPENCODE_VERSION as version, OPENCODE_CHANNEL as channel } from '../version.mjs';
import { parse } from '../../../../node_modules/.bun/jsonc-parser@3.3.1/node_modules/jsonc-parser/lib/esm/main.mjs';
import path__default from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { retain } from './retained-image.mjs';
import { parseReleaseVersion, action } from './updater-action.mjs';
import { errorMessage } from '../util/error.mjs';
import { decodeUnknownOption, fromJsonString, Array as ArraySchema, Struct, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { gen, orElseSucceed, flatMap, try as try_, fnUntraced, forEach, map, fail, tryPromise, mapError, scoped, logInfo, logWarning, fn, catch as catch_, as, void as void_, succeed, acquireRelease, andThen, provideService, ignore } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { FileSystem } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { make as make$1, get, set } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { make as make$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { exists, getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { toMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';

const methods = ["curl", "npm", "pnpm", "bun", "yarn", "vp", "brew", "winget"];
class UpgradeError extends Error {
  title;
  detail;
  command;
  retry;
  constructor(input, options) {
    super(input.detail, options);
    this.name = "UpgradeError";
    this.title = input.title;
    this.detail = input.detail;
    this.command = input.command;
    this.retry = input.retry;
  }
}
const decodeVpPackages = decodeUnknownOption(
  fromJsonString(ArraySchema(Struct({ name: String })))
);
const decodeManifestVersion = decodeUnknownOption(
  fromJsonString(Struct({ version: String }))
);
const installNames = {
  curl: "The OpenCode installer",
  npm: "npm",
  pnpm: "pnpm",
  bun: "Bun",
  yarn: "Yarn",
  vp: "Vite+",
  brew: "Homebrew",
  winget: "WinGet"
};
const wingetPackage = "Anomaly.OpenCode";
const wingetArgs = [
  "--id",
  wingetPackage,
  "--exact",
  "--source",
  "winget",
  "--accept-source-agreements",
  "--disable-interactivity"
];
function conciseDetail(input) {
  const lines = stripVTControlCharacters(input).trim().replaceAll("\r", "\n").split("\n").map((line) => line.trimEnd()).filter((line) => line.trim().length > 0);
  const tail = lines.slice(-12).join("\n");
  const clipped = tail.length > 2e3;
  const detail = clipped ? `…${tail.slice(-1999)}` : tail;
  if (!detail) return;
  if (lines.length <= 12 && !clipped) return detail;
  return `${detail}

Output shortened to the last 12 lines.`;
}
function errorDetail(cause) {
  if (cause instanceof AppProcessError) {
    const stderr = conciseDetail(cause.stderr ?? "");
    if (stderr) return stderr;
    if (cause.cause !== void 0) return errorDetail(cause.cause);
    return cause.message;
  }
  if (cause instanceof Error) {
    const detail = cause.cause === void 0 ? void 0 : errorDetail(cause.cause);
    if (!detail || detail === cause.message) return cause.message;
    return `${cause.message}: ${detail}`;
  }
  return errorMessage(cause);
}
function resultDetail(result) {
  return conciseDetail(result.stderr) ?? conciseDetail(result.stdout) ?? `The command exited with code ${result.code} without any error output.`;
}
class Service extends Service$1()("@opencode/cli/Updater") {
}
function decodePolicy(text) {
  const errors = [];
  const input = parse(text, errors, { allowTrailingComma: true });
  if (errors.length || typeof input !== "object" || input === null) return;
  if ("update" in input) {
    const value = input.update;
    if (value === "disable" || value === "notify" || value === "auto") return value;
    return;
  }
  if (!("autoupdate" in input)) return;
  if (input.autoupdate === false) return "disable";
  if (input.autoupdate === "notify") return "notify";
  if (input.autoupdate === true) return "auto";
}
const make = gen(function* () {
  const fs = yield* FileSystem;
  const global$1 = yield* Service$2;
  const appProcess = yield* Service$3;
  const flock = yield* EffectFlock.Service;
  const installedVersion = yield* make$1(version);
  const channel$1 = channel.replace(/[^a-zA-Z0-9._-]/g, "-");
  const executable = yield* fs.realPath(process.execPath).pipe(orElseSucceed(() => process.execPath));
  const installedPackage = yield* gen(function* () {
    const directory = path__default.dirname(path__default.dirname(executable));
    const manifest = yield* fs.readFileString(path__default.join(directory, "package.json")).pipe(flatMap((text) => try_(() => JSON.parse(text))));
    if (!/^@opencode(?:-ai)?\/cli(?:-node)?$/.test(manifest.name)) return;
    if (Object.values(manifest.bin ?? {}).some((bin) => path__default.resolve(directory, bin) === executable))
      return manifest.name;
  }).pipe(orElseSucceed(() => void 0));
  const installedFormula = ["opencode", "opencode-beta", "opencode-v2"].find(
    (name) => executable.includes(`${path__default.sep}Cellar${path__default.sep}${name}${path__default.sep}`)
  );
  const installedWinget = /[\\/]winget[\\/]packages[\\/]anomaly\.opencode_/i.test(executable);
  const installedOwner = !installedPackage ? void 0 : /[\\/]tools[\\/]image[\\/]packages[\\/]/.test(executable) ? { name: "Volta", command: "volta install " } : /[\\/]installs[\\/]npm-[^\\/]+[\\/]/.test(executable) ? { name: "mise", command: "mise use -g npm:" } : void 0;
  const packageDirectory = path__default.dirname(path__default.dirname(executable));
  const npmPackageDirectory = installedPackage ? path__default.join("/lib/node_modules", installedPackage) : void 0;
  const npmPrefix = npmPackageDirectory && !installedOwner && process.platform !== "win32" && packageDirectory.endsWith(npmPackageDirectory) ? packageDirectory.slice(0, -npmPackageDirectory.length) || void 0 : void 0;
  const npmPrefixArgs = npmPrefix ? ["--prefix", npmPrefix] : [];
  const npmBin = npmPrefix ? path__default.join(npmPrefix, "bin") : void 0;
  const prefixNpm = npmBin && (yield* fs.exists(path__default.join(npmBin, "npm")).pipe(orElseSucceed(() => false))) ? path__default.join(npmBin, "npm") : void 0;
  const npm = prefixNpm ?? "npm";
  const readPolicy = fnUntraced(function* () {
    const values = yield* forEach(
      ["config.json", "opencode.json", "opencode.jsonc"],
      (name) => fs.readFileString(path__default.join(global$1.config, name)).pipe(
        map(decodePolicy),
        orElseSucceed(() => void 0)
      )
    );
    return values.findLast((value) => value !== void 0) ?? "notify";
  });
  const exec = fnUntraced(function* (command, timeout = "30 seconds") {
    const options = command[0] === prefixNpm ? { env: { PATH: [npmBin, process.env.PATH].filter(Boolean).join(path__default.delimiter) }, extendEnv: true } : void 0;
    return yield* appProcess.run(make$2(command[0], command.slice(1), options), {
      timeout,
      maxOutputBytes: 1e5,
      maxErrorBytes: 1e5
    }).pipe(
      map((result) => ({
        code: result.exitCode,
        stdout: result.stdout.toString("utf8"),
        stderr: result.stderr.toString("utf8")
      }))
    );
  });
  const curlPath = path__default.resolve(
    global$1.home,
    ".opencode",
    "bin",
    process.platform === "win32" ? "opencode.exe" : "opencode"
  );
  const curlBinary = yield* fs.realPath(curlPath).pipe(orElseSucceed(() => curlPath));
  const installerBash = fnUntraced(function* () {
    if (process.platform !== "win32") return "bash";
    if (process.env.OPENCODE_GIT_BASH_PATH) return process.env.OPENCODE_GIT_BASH_PATH;
    const git = yield* exec(["git", "--exec-path"]).pipe(orElseSucceed(() => void 0));
    const bash = git?.code === 0 ? path__default.resolve(git.stdout.trim(), "..", "..", "..", "bin", "bash.exe") : void 0;
    if (bash && (yield* fs.exists(bash).pipe(orElseSucceed(() => false)))) return bash;
    return yield* fail(
      new UpgradeError({
        title: "Git Bash is required to update OpenCode",
        detail: "The OpenCode installer runs with Git Bash on Windows, and it was not found.",
        retry: "Install Git for Windows or set OPENCODE_GIT_BASH_PATH, then run opencode upgrade again."
      })
    );
  });
  const method = fnUntraced(function* () {
    if (executable === curlBinary) return "curl";
    if (installedFormula) return "brew";
    if (installedWinget) return "winget";
    if (!installedPackage || installedOwner) return;
    const parts = executable.toLowerCase().split(path__default.sep).map((part) => part.replace(/^\./, ""));
    const checks = [
      { method: "npm", command: [npm, "list", "-g", "--depth=0", ...npmPrefixArgs, installedPackage] },
      { method: "pnpm", command: ["pnpm", "list", "-g", "--depth=0", installedPackage] },
      { method: "bun", command: ["bun", "pm", "ls", "-g"] },
      { method: "yarn", command: ["yarn", "global", "list"] },
      { method: "vp", command: ["vp", "list", "-g", "--json", installedPackage] }
    ];
    checks.sort((a, b) => Number(parts.includes(b.method)) - Number(parts.includes(a.method)));
    const results = yield* forEach(
      checks,
      (check2) => exec(check2.command).pipe(
        orElseSucceed(() => ({ code: 1, stdout: "", stderr: "" })),
        map((result) => ({ check: check2, result }))
      ),
      { concurrency: "unbounded" }
    );
    return results.find((result) => {
      if (result.check.method !== "vp") return result.result.stdout.includes(installedPackage);
      return exists(
        decodeVpPackages(result.result.stdout),
        (packages) => packages.some((item) => item.name === installedPackage)
      );
    })?.check.method;
  });
  const removalCommand = (method2) => {
    if (method2 === "winget") return ["winget", "uninstall", ...wingetArgs];
    if (method2 === "curl" || method2 === "brew" || !installedPackage) return void 0;
    const commands = {
      npm: [npm, "uninstall", "--global", ...npmPrefixArgs, installedPackage],
      pnpm: ["pnpm", "remove", "--global", installedPackage],
      bun: ["bun", "remove", "--global", installedPackage],
      yarn: ["yarn", "global", "remove", installedPackage],
      vp: ["vp", "uninstall", "-g", installedPackage]
    };
    return commands[method2];
  };
  const removal = (method2) => {
    const command = removalCommand(method2);
    if (!command) return void 0;
    return {
      command,
      run: retaining(
        method2,
        exec(command, "5 minutes").pipe(
          flatMap((result) => result.code === 0 ? void_ : fail(new Error(resultDetail(result))))
        ),
        global$1.tmp
      )
    };
  };
  const release = fnUntraced(function* (method2) {
    const distribution = method2 === "brew" ? "homebrew" : "npm";
    const core = method2 === "brew" && installedFormula === "opencode";
    const response = yield* tryPromise({
      try: (signal) => fetch(
        core ? "https://formulae.brew.sh/api/formula/opencode.json" : `https://opencode.ai/update/api/${encodeURIComponent(channel$1)}/${encodeURIComponent(artifact)}/${distribution}?current=${encodeURIComponent(version)}`,
        {
          signal: AbortSignal.any([signal, AbortSignal.timeout(1e4)])
        }
      ),
      catch: (cause) => new UpgradeError(
        {
          title: "Could not check for OpenCode updates",
          detail: errorDetail(cause),
          retry: "Check your network, then run opencode upgrade again."
        },
        { cause }
      )
    });
    if (!response.ok)
      return yield* fail(
        new UpgradeError({
          title: "Could not check for OpenCode updates",
          detail: `The update service returned HTTP ${response.status}.`,
          retry: "Try again in a few minutes."
        })
      );
    const data = yield* tryPromise({
      try: () => response.json(),
      catch: (cause) => new UpgradeError(
        {
          title: "Could not read the OpenCode update information",
          detail: errorDetail(cause),
          retry: "Try again in a few minutes."
        },
        { cause }
      )
    });
    const version$1 = core ? data.versions?.stable : data.version;
    const packageName = core ? "opencode" : data.metadata?.package;
    if (!version$1 || !packageName)
      return yield* fail(
        new UpgradeError({
          title: "Could not read the OpenCode update information",
          detail: "The update service returned incomplete release information.",
          retry: "Try again in a few minutes."
        })
      );
    return { package: packageName, version: version$1 };
  });
  const wingetVersion = fnUntraced(function* () {
    const failure = (detail, cause) => new UpgradeError(
      {
        title: "Could not check for OpenCode updates",
        detail,
        command: ["winget", "search", ...wingetArgs].join(" "),
        retry: "Fix the issue above, then run opencode upgrade again."
      },
      cause === void 0 ? void 0 : { cause }
    );
    const result = yield* exec(["winget", "search", ...wingetArgs], "1 minute").pipe(
      mapError((cause) => failure(errorDetail(cause), cause))
    );
    const version = result.stdout.split(/\r?\n|\r/).map((line) => line.trim().split(/\s+/)).flatMap((tokens) => {
      const index = tokens.findIndex((token) => token.toLowerCase() === wingetPackage.toLowerCase());
      return index === -1 ? [] : tokens.slice(index + 1, index + 2);
    }).find((token) => parseReleaseVersion(token));
    if (result.code !== 0 || !version) return yield* fail(failure(resultDetail(result)));
    return version;
  });
  const latest = (selected) => (selected ? succeed(selected) : method()).pipe(
    flatMap(
      (method2) => method2 === "winget" ? wingetVersion() : release(method2).pipe(map((data) => data.version))
    )
  );
  const managedError = (owner, target) => new UpgradeError({
    title: `OpenCode is managed by ${owner.name}`,
    detail: `This copy was installed with ${owner.name}, which keeps its own record of the installed version, so OpenCode won't update it directly.`,
    command: `${owner.command}${target}`,
    retry: "Run the command above, then restart OpenCode."
  });
  const managedMessage = (error) => `${error.title}. Update it with ${error.command}`;
  const managed = fnUntraced(function* (input) {
    if (!installedOwner) return;
    if (input !== void 0 && !parseReleaseVersion(input))
      return yield* fail(new Error(`Invalid version: ${input}`));
    const data = yield* release("npm");
    return managedError(installedOwner, `${data.package}@${input?.trim().replace(/^v/, "") ?? data.version}`);
  });
  const temporaryDirectory = (prefix) => acquireRelease(
    fs.makeTempDirectory({ directory: global$1.cache, prefix }),
    (directory) => fs.remove(directory, { recursive: true, force: true }).pipe(ignore)
  );
  const retaining = (method2, effect, directory = global$1.cache) => {
    if (process.platform !== "win32" || method2 === "brew") return effect;
    const owned = method2 === "curl" ? executable === curlBinary : method2 === "winget" ? installedWinget : installedPackage !== void 0;
    if (!owned) return effect;
    return scoped(retain(directory, "upgrade").pipe(andThen(effect))).pipe(
      provideService(FileSystem, fs)
    );
  };
  const runUpgrade = (input) => {
    const failure = (detail, cause) => new UpgradeError(
      {
        title: input.title ?? `${installNames[input.method]} could not install OpenCode`,
        detail,
        command: (input.displayCommand ?? input.command).join(" "),
        retry: input.retry ?? "Fix the issue above, then run opencode upgrade again."
      },
      cause === void 0 ? void 0 : { cause }
    );
    return exec(input.command, "5 minutes").pipe(
      flatMap(
        (result) => result.code === 0 ? succeed(result) : fail(failure(resultDetail(result)))
      ),
      mapError(
        (cause) => cause instanceof UpgradeError ? cause : failure(
          cause instanceof AppProcessError && cause.stderr === void 0 && cause.cause === void 0 ? `Failed to update with ${input.method}` : errorDetail(cause),
          cause
        )
      )
    );
  };
  const upgrade = fnUntraced(function* (method2, input) {
    if (!parseReleaseVersion(input)) return yield* fail(new Error(`Invalid version: ${input}`));
    const version = input.trim().replace(/^v/, "");
    const packageName = method2 === "winget" ? wingetPackage : method2 === "brew" && installedFormula === "opencode" ? "opencode" : (yield* release(method2)).package;
    const target = `${packageName}@${version}`;
    if (installedPackage && packageName !== installedPackage && (method2 === "pnpm" || method2 === "yarn")) {
      return yield* fail(new Error(`Reinstall ${target} with ${method2} to migrate from ${installedPackage}.`));
    }
    const commands = {
      // Keep the old package: uninstalling it can unlink the replacement command.
      npm: [
        npm,
        "install",
        "--global",
        ...npmPrefixArgs,
        `--allow-scripts=${packageName}`,
        ...installedPackage && packageName !== installedPackage ? ["--force"] : [],
        target
      ],
      pnpm: ["pnpm", "add", "--global", `--allow-build=${packageName}`, target],
      yarn: ["yarn", "global", "add", target],
      vp: installedPackage && packageName !== installedPackage ? ["vp", "install", "-g", "--force", target] : ["vp", "update", "-g", target]
    };
    yield* scoped(
      gen(function* () {
        yield* flock.acquire("cli-upgrade", void 0, { timeoutMs: toMillis("15 minutes") });
        if (method2 === "bun") {
          yield* fs.makeDirectory(global$1.cache, { recursive: true });
          const cache = yield* temporaryDirectory("update-");
          return yield* retaining(
            method2,
            runUpgrade({
              method: method2,
              command: ["bun", "install", "--global", "--trust", "--cache-dir", cache, target],
              displayCommand: ["bun", "install", "--global", "--trust", target]
            })
          );
        }
        if (method2 === "curl") {
          const bash = yield* installerBash();
          yield* fs.makeDirectory(global$1.cache, { recursive: true });
          const directory = yield* temporaryDirectory("update-");
          const installer = path__default.join(directory, "install");
          yield* runUpgrade({
            method: method2,
            command: ["curl", "-fsSL", "-o", installer, "https://opencode.ai/v2/install"],
            displayCommand: ["curl", "-fsSL", "https://opencode.ai/v2/install"],
            title: "Could not download the OpenCode installer",
            retry: "Check your network, then run opencode upgrade again."
          });
          return yield* retaining(
            method2,
            runUpgrade({
              method: method2,
              command: [bash, installer, "--version", version, "--no-modify-path"],
              displayCommand: ["opencode", "upgrade", version, "--method", "curl"],
              title: "The OpenCode installer failed"
            })
          );
        }
        if (method2 === "brew") return yield* runUpgrade({ method: method2, command: ["brew", "upgrade", packageName] });
        if (method2 === "winget")
          return yield* retaining(
            method2,
            runUpgrade({
              method: method2,
              command: [
                "winget",
                "upgrade",
                ...wingetArgs,
                "--version",
                version,
                "--silent",
                "--accept-package-agreements"
              ]
            })
          );
        return yield* retaining(method2, runUpgrade({ method: method2, command: commands[method2] }));
      })
    ).pipe(
      mapError(
        (cause) => cause instanceof UpgradeError ? cause : new UpgradeError(
          {
            title: "Could not prepare the OpenCode upgrade",
            detail: errorDetail(cause),
            retry: "Fix the issue above, then run opencode upgrade again."
          },
          { cause }
        )
      )
    );
    if (installedPackage !== packageName || !(method2 === "npm" || method2 === "bun" || method2 === "yarn")) return;
    const installed = yield* fs.readFileString(path__default.join(packageDirectory, "package.json")).pipe(
      map((text) => getOrUndefined(decodeManifestVersion(text))?.version),
      orElseSucceed(() => void 0)
    );
    if (installed !== version)
      return yield* fail(
        new UpgradeError({
          title: `${installNames[method2]} did not update this copy of OpenCode`,
          detail: `${installNames[method2]} reported success, but ${executable} is still version ${installed ?? "unknown"}.`,
          retry: `Update the copy at ${executable} with the package manager that installed it, then run opencode upgrade again.`
        })
      );
  });
  const inspect = fnUntraced(function* () {
    if (["1", "true"].includes(process.env.OPENCODE_DISABLE_AUTOUPDATE?.toLowerCase() ?? "")) {
      yield* logInfo("update check skipped", {
        reason: "disabled",
        version: version,
        channel: channel
      });
      return void 0;
    }
    const policy = yield* readPolicy();
    if (policy === "disable") {
      yield* logInfo("update check skipped", { reason: "policy-disabled" });
      return void 0;
    }
    const current = yield* get(installedVersion);
    const version$1 = yield* latest();
    yield* logInfo("update check", {
      current,
      latest: version$1
    });
    const next = action(current, version$1, policy);
    if (next === "none") {
      yield* logInfo("update check done", { action: "up-to-date" });
      return void 0;
    }
    yield* logInfo("OpenCode update available", { current, latest: version$1, action: next });
    return { policy, version: version$1 };
  });
  const install = fnUntraced(function* (version) {
    const detected = yield* method();
    if (!detected) {
      yield* logWarning("update skipped: installation method not found");
      return false;
    }
    const current = yield* get(installedVersion);
    yield* upgrade(detected, version);
    yield* set(installedVersion, version);
    yield* logInfo("updated OpenCode", { from: current, to: version, method: detected });
    return true;
  });
  const apply = fn("cli.updater.apply")(function* (version) {
    if (yield* install(version)) return;
    const error = yield* managed(version);
    return yield* fail(
      new Error(
        error ? managedMessage(error) : "Could not detect the installation method. Update with your package manager or download the latest release."
      )
    );
  });
  const check = fn("cli.updater.check")(function* () {
    const detected = yield* method();
    if (!detected && installedOwner) {
      const data = yield* release("npm");
      if (action(version, data.version, "auto") === "none") return void 0;
      return {
        type: "unavailable",
        message: managedMessage(managedError(installedOwner, `${data.package}@${data.version}`))
      };
    }
    if (!detected)
      return {
        type: "unavailable",
        message: "Could not detect the installation method. Update with your package manager or download the latest release."
      };
    const version$1 = yield* latest(detected);
    if (!parseReleaseVersion(version$1)) return yield* fail(new Error(`Invalid version: ${version$1}`));
    const current = yield* get(installedVersion);
    if (action(current, version$1, "auto") === "none") {
      return action(version, current, "auto") === "none" ? void 0 : { type: "installed", version: current };
    }
    return { type: "available", version: version$1 };
  });
  const run = fn("cli.updater.run")(
    function* (onInstall = () => {
    }) {
      const result = yield* inspect();
      if (!result) return void 0;
      if (result.policy === "notify") return { type: "available", version: result.version };
      onInstall(result.version);
      if (!(yield* install(result.version))) return yield* fail(new Error("Installation method not found"));
      return { type: "installed", version: result.version };
    },
    catch_((error) => logWarning("update check failed", { error }).pipe(as(void 0)))
  );
  return Service.of({ run, check, apply, method, managed, latest, upgrade, removal });
});
const layer = effect(Service, make);

export { Service, UpgradeError, action, decodePolicy, layer, methods };
