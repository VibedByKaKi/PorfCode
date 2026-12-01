import { intro as Ge, log as T, outro as Fe, spinner as J, confirm as ke } from '../../../../../node_modules/.bun/@clack_prompts@1.0.0-alpha.1/node_modules/@clack/prompts/dist/index.mjs';
import { Service as Service$2 } from '../../../../client/src/effect/service.mjs';
import { Service } from '../../../../util/src/global.mjs';
import path__default from 'node:path';
import { Commands } from '../commands.mjs';
import { handler } from '../../framework/runtime.mjs';
import { shutdownPersistentPty } from '../../services/server-connection.mjs';
import { relocate } from '../../services/retained-image.mjs';
import { Service as Service$1 } from '../../services/updater.mjs';
import { requireInteractive, prompt, handlePromptErrors } from '../../ui/prompt.mjs';
import { errorMessage } from '../../util/error.mjs';
import { fn, forEach, gen, ignore, tap, sync, tapCause, retry, catch as catch_, flatMap, fail, fnUntraced, filter, map, orElseSucceed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { FileSystem } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { max, spaced, recurs } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';

const uninstall = handler(
  Commands.commands.uninstall,
  fn("cli.uninstall")(function* (input) {
    Ge("Uninstall OpenCode");
    const fs = yield* FileSystem;
    const global$1 = yield* Service;
    const updater = yield* Service$1;
    const method = yield* updater.method();
    const removal = method ? updater.removal(method) : void 0;
    const services = (yield* fs.exists(global$1.state)) ? (yield* fs.readDirectory(global$1.state)).filter((name) => /^service(?:-.*)?\.json$/.test(name)) : [];
    const shell = method === "curl" ? yield* shellConfigs(global$1.home) : [];
    T.info(`Installation method: ${method ?? "unknown"}`);
    T.message("The following global files will be removed (shared by OpenCode versions and channels):");
    if (yield* fs.exists(global$1.cache)) T.info(`  Cache: ${global$1.cache}`);
    services.forEach(
      (name) => T.info(`  Stop background service and persistent terminals: ${path__default.join(global$1.state, name)}`)
    );
    shell.forEach((file) => T.info(`  Shell PATH: ${file}`));
    if (removal) T.info(`  Package: ${removal.command.join(" ")}`);
    if (method === "curl") T.info(`  Binary (manual removal): ${process.execPath}`);
    if (!method) T.warn("Could not detect the installation method. Remove the installation manually after cleanup.");
    if (input.dryRun) {
      T.warn("Dry run - no changes made");
      Fe("Done");
      return;
    }
    if (!input.force) {
      yield* requireInteractive("Use --force to uninstall without an interactive terminal, or --dry-run to preview.");
      const accepted = yield* prompt(
        () => ke({ message: "Are you sure you want to uninstall?", initialValue: false })
      );
      if (!accepted) {
        Fe("Cancelled");
        return;
      }
    }
    const progress = J();
    if (services.length) {
      progress.start("Stopping background services...");
      yield* forEach(
        services,
        (name) => gen(function* () {
          const options = { file: path__default.join(global$1.state, name) };
          yield* shutdownPersistentPty(options).pipe(ignore);
          yield* Service$2.stop(options);
        })
      ).pipe(
        tap(() => sync(() => progress.stop("Background services stopped"))),
        tapCause(() => sync(() => progress.stop("Failed to stop background services", 1)))
      );
    }
    if (process.platform === "win32") yield* relocate(global$1.cache, global$1.tmp);
    const errors = [];
    progress.start("Removing Cache...");
    yield* fs.remove(global$1.cache, { recursive: true, force: true }).pipe(
      // Windows reports a terminated service as gone before it releases its file handles,
      // so the first removal can race that teardown.
      retry({
        while: (error) => process.platform === "win32" && error.reason._tag === "Busy",
        schedule: max([spaced("250 millis"), recurs(40)])
      }),
      tap(() => sync(() => progress.stop("Removed Cache"))),
      catch_(
        (error) => sync(() => {
          progress.stop("Failed to remove Cache", 1);
          errors.push(`Cache: ${errorMessage(error)}`);
        })
      )
    );
    yield* forEach(
      shell,
      (file) => fs.readFileString(file).pipe(
        flatMap((content) => fs.writeFileString(file, cleanShellConfig(content))),
        catch_((error) => sync(() => errors.push(`Shell config ${file}: ${errorMessage(error)}`)))
      )
    );
    if (removal) {
      progress.start(`Running ${removal.command.join(" ")}...`);
      yield* removal.run.pipe(
        tap(() => sync(() => progress.stop("Package removed"))),
        catch_(
          (error) => sync(() => {
            progress.stop("Package manager uninstall failed", 1);
            errors.push(errorMessage(error));
            T.warn(`Run manually: ${removal.command.join(" ")}`);
          })
        )
      );
    }
    if (method === "curl") {
      T.message("To finish removing the binary, run:");
      T.info(`  rm '${process.execPath.replaceAll("'", "'\\''")}'`);
    }
    if (errors.length) yield* fail(new Error(errors.join("\n")));
    Fe("Done");
  }, handlePromptErrors)
);
const shellConfigs = fnUntraced(function* (home) {
  const fs = yield* FileSystem;
  const bin = path__default.dirname(process.execPath);
  if ((yield* fs.readDirectory(bin)).some((name) => name !== path__default.basename(process.execPath))) return [];
  const xdg = process.env.XDG_CONFIG_HOME || path__default.join(home, ".config");
  const zsh = process.env.ZDOTDIR || home;
  const candidates = {
    fish: [path__default.join(home, ".config/fish/config.fish"), path__default.join(xdg, "fish/config.fish")],
    zsh: [
      path__default.join(zsh, ".zshrc"),
      path__default.join(zsh, ".zshenv"),
      path__default.join(xdg, "zsh/.zshrc"),
      path__default.join(xdg, "zsh/.zshenv")
    ],
    bash: [
      path__default.join(home, ".bashrc"),
      path__default.join(home, ".bash_profile"),
      path__default.join(home, ".profile"),
      path__default.join(xdg, "bash/.bashrc"),
      path__default.join(xdg, "bash/.bash_profile")
    ],
    ash: [path__default.join(home, ".ashrc"), path__default.join(home, ".profile")],
    sh: [path__default.join(home, ".ashrc"), path__default.join(home, ".profile")]
  };
  const files = [...new Set(candidates[path__default.basename(process.env.SHELL || "bash")] ?? candidates.bash)];
  return yield* filter(
    files,
    (file) => fs.readFileString(file).pipe(
      map((content) => cleanShellConfig(content) !== content),
      orElseSucceed(() => false)
    )
  );
});
function cleanShellConfig(content) {
  const lines = content.split("\n");
  const entry = (line) => /^(?:export PATH=|fish_add_path\s)/.test(line.trim()) && line.includes(".opencode/bin");
  return lines.filter((line, index) => !entry(line) && !(line.trim() === "# opencode" && entry(lines[index + 1] ?? ""))).join("\n");
}

export { uninstall as default };
