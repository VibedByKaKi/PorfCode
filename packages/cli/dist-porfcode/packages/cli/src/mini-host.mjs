import { createModelPreferenceRepository } from '../../tui/src/model-preference.mjs';
import NFS__default from 'node:fs';
import { readFile } from 'node:fs/promises';
import path__default from 'node:path';
import { ReadStream } from 'node:tty';
import { OPENCODE_VERSION as version } from './version.mjs';

const INTERACTIVE_INPUT_ERROR = "opencode mini requires a controlling terminal for input";
function preferences(statePath) {
  const repository = createModelPreferenceRepository(path__default.join(statePath, "model.json"));
  return {
    async resolveVariant(model) {
      if (!model) return;
      return repository.resolveVariant(model);
    },
    async saveVariant(model, variant) {
      if (!model) return;
      await repository.saveVariant(model, variant).catch(() => void 0);
    }
  };
}
function signal(name) {
  return {
    subscribe(listener) {
      let subscribed = true;
      process.on(name, listener);
      return () => {
        if (!subscribed) return;
        subscribed = false;
        process.off(name, listener);
      };
    }
  };
}
function createTrace(logPath, diagnostics) {
  if (!process.env.OPENCODE_DIRECT_TRACE) return;
  const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const target = path__default.join(logPath, "direct", `${stamp}-${diagnostics.pid}.jsonl`);
  const text = (data) => JSON.stringify(data, (_key, value) => typeof value === "bigint" ? String(value) : value, 0);
  NFS__default.mkdirSync(path__default.dirname(target), { recursive: true });
  NFS__default.writeFileSync(
    path__default.join(logPath, "direct", "latest.json"),
    text({
      time: (/* @__PURE__ */ new Date()).toISOString(),
      ...diagnostics,
      path: target
    }) + "\n"
  );
  const trace = {
    write(type, data) {
      NFS__default.appendFileSync(
        target,
        text({
          time: (/* @__PURE__ */ new Date()).toISOString(),
          pid: diagnostics.pid,
          type,
          data
        }) + "\n"
      );
    }
  };
  trace.write("trace.start", {
    argv: diagnostics.argv,
    cwd: diagnostics.cwd,
    path: target
  });
  return trace;
}
function openTerminalStdin(target) {
  return new ReadStream(NFS__default.openSync(target, "r"));
}
function resolveInteractiveStdin(stdin = process.stdin, open = openTerminalStdin, platform = process.platform) {
  if (stdin.isTTY) return { stdin, cleanup() {
  } };
  const target = platform === "win32" ? "CONIN$" : "/dev/tty";
  try {
    const source = open(target);
    let cleaned = false;
    return {
      stdin: source,
      cleanup() {
        if (cleaned) return;
        cleaned = true;
        source.destroy();
      }
    };
  } catch (error) {
    throw new Error(INTERACTIVE_INPUT_ERROR, { cause: error });
  }
}
async function usingInteractiveStdin(run, resolve = resolveInteractiveStdin) {
  const terminal = resolve();
  try {
    return await run(terminal);
  } finally {
    terminal.cleanup();
  }
}
function createMiniHost(input) {
  const paths = input.paths;
  const diagnostics = {
    pid: process.pid,
    cwd: input.directory,
    argv: process.argv.slice(2)
  };
  return {
    version: version,
    terminal: { stdin: input.terminal.stdin },
    platform: process.platform,
    stdout: {
      write(value) {
        process.stdout.write(value);
      }
    },
    files: {
      readText: (url) => readFile(new URL(url), "utf8")
    },
    editor: {
      async open(options) {
        const { openEditor } = await import('../../tui/src/editor.mjs');
        return openEditor(options);
      }
    },
    paths: { home: paths.home },
    signals: {
      sigint: signal("SIGINT"),
      sigusr2: signal("SIGUSR2")
    },
    startup: {
      showTiming: ["1", "true"].includes(process.env.OPENCODE_SHOW_TTFD?.toLowerCase() ?? ""),
      now: () => performance.now()
    },
    diagnostics: {
      trace: createTrace(paths.log, diagnostics)
    },
    preferences: preferences(paths.state)
  };
}

export { INTERACTIVE_INPUT_ERROR, createMiniHost, resolveInteractiveStdin, usingInteractiveStdin };
