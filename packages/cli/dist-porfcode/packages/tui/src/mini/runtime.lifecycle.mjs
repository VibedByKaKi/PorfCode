import path__default from 'path';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { isFallbackTitle } from '../../../util/src/session-title-fallback.mjs';
import { setTerminalTitle } from '../util/renderer.mjs';
import { monoSnapshot } from './mono.mjs';
import { entrySplash, exitSplash } from './splash.mjs';
import { resolveRunTheme } from './theme.mjs';
import { resolveMiniSettings } from './runtime.boot.mjs';
import { formatModelLabel } from './variant.shared.mjs';
import { createCliRenderer2, CliRenderEvents2, buildKittyKeyboardFlags2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

const FOOTER_HEIGHT = 4;
async function shutdown(renderer) {
  if (renderer.isDestroyed) {
    return renderer.closed.catch(() => {
    });
  }
  if (renderer.externalOutputMode === "capture-stdout") {
    renderer.externalOutputMode = "passthrough";
  }
  if (renderer.screenMode === "split-footer") {
    renderer.screenMode = "main-screen";
  }
  if (!renderer.isDestroyed) {
    renderer.destroy();
  }
  await renderer.closed.catch(() => {
  });
}
function splashTitle(title, history) {
  if (title && !isFallbackTitle(title)) return title;
  return history.find((item) => item.text.trim().length > 0)?.text ?? title;
}
function directoryLabel(directory, home) {
  const resolved = path__default.resolve(directory);
  const display = resolved === home ? "~" : resolved.startsWith(`${home}${path__default.sep}`) ? resolved.replace(home, "~") : resolved;
  return display.replaceAll("\\", "/");
}
function queueSplash(renderer, state, phase, write) {
  if (state[phase]) {
    return false;
  }
  if (!write) {
    return false;
  }
  state[phase] = true;
  renderer.writeToScrollback(write);
  renderer.requestRender();
  return true;
}
async function createRuntimeLifecycle(input) {
  const footerTask = import('./footer.mjs');
  const tuiConfig = await input.tuiConfig;
  const miniSettings = resolveMiniSettings(tuiConfig);
  const mono = miniSettings.mono;
  const renderer = await createCliRenderer2({
    stdin: input.host.terminal.stdin,
    targetFps: 30,
    maxFps: 60,
    useMouse: false,
    autoFocus: false,
    openConsoleOnError: false,
    exitOnCtrlC: false,
    useKittyKeyboard: mono ? { disambiguate: false, alternateKeys: false, events: false, allKeysAsEscapes: false, reportText: false } : { events: input.host.platform === "win32" },
    screenMode: "split-footer",
    footerHeight: FOOTER_HEIGHT,
    externalOutputMode: "capture-stdout",
    consoleMode: "disabled",
    clearOnShutdown: false
  });
  if (mono) renderer.on(CliRenderEvents2.EXTERNAL_OUTPUT, monoSnapshot);
  const setTitle = (title) => {
    if (input.host.platform !== "linux") return;
    if (!title || isFallbackTitle(title)) return setTerminalTitle(renderer, "OpenCode");
    setTerminalTitle(renderer, `OC | ${title.length > 40 ? title.slice(0, 37) + "…" : title}`);
  };
  setTitle(input.sessionTitle);
  const theme = await resolveRunTheme(renderer, tuiConfig.theme, mono);
  renderer.setBackgroundColor(theme.background);
  const state = {
    entry: false,
    exit: false
  };
  const startup = miniSettings.splash === "show" && !mono && tuiConfig.animations !== false ? { version: input.host.version, detail: directoryLabel(input.getDirectory(), input.host.paths.home) } : void 0;
  queueSplash(
    renderer,
    state,
    "entry",
    miniSettings.splash === "show" && !startup ? entrySplash({
      version: input.host.version,
      theme: theme.splash,
      detail: directoryLabel(input.getDirectory(), input.host.paths.home),
      mono
    }) : void 0
  );
  await renderer.idle().catch(() => {
  });
  if (mono) renderer.off(CliRenderEvents2.EXTERNAL_OUTPUT, monoSnapshot);
  const { RunFooter } = await footerTask;
  let closed = false;
  let sigintRegistered = false;
  let detachSigintListener;
  const footer = new RunFooter(renderer, {
    directory: input.getDirectory,
    findFiles: input.findFiles,
    agents: input.agents,
    references: input.references,
    agent: input.agent,
    modelLabel: input.model ? formatModelLabel(input.model, input.variant) : "Default model",
    model: input.model,
    variant: input.variant,
    first: input.first,
    history: input.history,
    theme,
    // The transcript always starts one row below the terminal's prior output,
    // even when the entry splash itself is hidden.
    wrote: true,
    startup,
    tuiConfig,
    miniSettings: {
      current: miniSettings,
      update: input.onMiniSettingChange
    },
    onMonoChange: (mono2) => {
      if (mono2) {
        renderer.disableKittyKeyboard();
        return;
      }
      renderer.enableKittyKeyboard(buildKittyKeyboardFlags2({ events: input.host.platform === "win32" }));
    },
    onPermissionReply: input.onPermissionReply,
    onFormReply: input.onFormReply,
    onFormCancel: input.onFormCancel,
    onCycleVariant: input.onCycleVariant,
    onAgentSelect: input.onAgentSelect,
    onModelSelect: input.onModelSelect,
    onVariantSelect: input.onVariantSelect,
    onInterrupt: input.onInterrupt,
    onQueuedPromptAction: input.onQueuedPromptAction,
    onEditorOpen: async ({ value }) => {
      if (closed || renderer.isDestroyed) {
        return;
      }
      await renderer.idle().catch(() => {
      });
      detachSigint();
      const detachIgnore = input.host.signals.sigint.subscribe(() => {
      });
      try {
        return await input.host.editor.open({
          value,
          cwd: input.getDirectory(),
          renderer,
          stdin: input.host.terminal.stdin
        });
      } finally {
        detachIgnore();
        attachSigint();
      }
    },
    subscribeThemeSignal: input.host.signals.sigusr2.subscribe,
    onSubagentSelect: input.onSubagentSelect,
    onSubagentInterrupt: input.onSubagentInterrupt
  });
  const sigint = () => {
    footer.requestExit();
  };
  const attachSigint = () => {
    if (closed || sigintRegistered) {
      return;
    }
    detachSigintListener = input.host.signals.sigint.subscribe(sigint);
    sigintRegistered = true;
  };
  const detachSigint = () => {
    if (!sigintRegistered) {
      return;
    }
    detachSigintListener?.();
    detachSigintListener = void 0;
    sigintRegistered = false;
  };
  attachSigint();
  const close = async (next) => {
    if (closed) {
      return;
    }
    closed = true;
    detachSigint();
    let wroteExit = false;
    try {
      footer.finishStartup();
      await footer.idle().catch(() => {
      });
      if (!renderer.isDestroyed && next.showExit && footer.currentMiniSettings().splash === "show") {
        const sessionID = next.sessionID || input.getSessionID?.() || input.sessionID;
        wroteExit = queueSplash(
          renderer,
          state,
          "exit",
          exitSplash({
            title: splashTitle(next.sessionTitle ?? input.sessionTitle, next.history ?? input.history),
            session_id: sessionID,
            theme: footer.currentTheme().splash,
            mono: footer.currentMiniSettings().mono
          })
        );
        await renderer.idle().catch(() => {
        });
      }
    } finally {
      footer.close();
      await footer.idle().catch(() => {
      });
      footer.destroy();
      if (input.host.platform === "linux") setTerminalTitle(renderer, "");
      await shutdown(renderer);
      if (!wroteExit) {
        input.host.stdout.write("\n");
      }
    }
  };
  return {
    footer,
    refreshTheme() {
      footer.refreshTheme();
    },
    setTitle,
    onResize(fn) {
      let width = renderer.terminalWidth;
      let height = renderer.terminalHeight;
      const resize = () => {
        if (width === renderer.terminalWidth && height === renderer.terminalHeight) {
          return;
        }
        width = renderer.terminalWidth;
        height = renderer.terminalHeight;
        fn();
      };
      renderer.on(CliRenderEvents2.RESIZE, resize);
      return () => renderer.off(CliRenderEvents2.RESIZE, resize);
    },
    async resetForReplay() {
      if (closed || renderer.isDestroyed || footer.isClosed) {
        throw new Error("runtime closed");
      }
      await footer.idle();
      if (closed || renderer.isDestroyed || footer.isClosed) {
        throw new Error("runtime closed");
      }
      footer.resetForReplay(true);
      renderer.resetSplitFooterForReplay({ clearSavedLines: true });
      renderer.writeToScrollback(
        entrySplash({
          version: input.host.version,
          theme: footer.currentTheme().splash,
          detail: directoryLabel(input.getDirectory(), input.host.paths.home),
          mono: footer.currentMiniSettings().mono
        })
      );
      renderer.requestRender();
      await renderer.idle().catch(() => {
      });
    },
    close
  };
}

export { createRuntimeLifecycle };
