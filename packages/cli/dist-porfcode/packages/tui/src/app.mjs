import { render, createComponent as createComponent2, mergeProps as mergeProps3, useTerminalDimensions, useRenderer, createElement, insertNode, setProp, insert, memo as memo2, effect } from '../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { existsSync } from 'fs';
import path__default from 'path';
import './component/spinner-renderable.mjs';
import { Service as Service$1 } from '../../client/src/effect/service.mjs';
import { make } from '../../client/src/promise/client.mjs';
import { Service } from '../../util/src/global.mjs';
import { noTimeoutFetch } from '../../util/src/no-timeout-fetch.mjs';
import { ClipboardProvider, useClipboard } from './context/clipboard.mjs';
import { LogProvider } from './context/log.mjs';
import { ExitProvider, useExit } from './context/exit.mjs';
import { EpilogueProvider } from './context/epilogue.mjs';
import { epilogue } from './util/presentation.mjs';
import { handleSelectionKey, copy, copyOnSelectRelease } from './util/selection.mjs';
import '../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { RouteProvider, useRoute } from './context/route.mjs';
import { ErrorBoundary, createMemo, onMount, createEffect, createSignal, Show, Switch, Match, onCleanup, batch } from '../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { TuiAppProvider, TuiPathsProvider, TuiLifecycleProvider, TuiTerminalEnvironmentProvider, TuiStartupProvider, useTuiApp, useTuiStartup, useTuiTerminalEnvironment, useTuiPaths } from './context/runtime.mjs';
import { DialogProvider, useDialog } from './ui/dialog.mjs';
import { DialogIntegration } from './component/dialog-integration.mjs';
import { ErrorComponent } from './component/error-component.mjs';
import { PluginRouteMissing } from './component/plugin-route-missing.mjs';
import { EditorContextProvider } from './context/editor.mjs';
import { useEvent } from './context/event.mjs';
import { ClientProvider, useClient } from './context/client.mjs';
import { StartupLoading } from './component/startup-loading.mjs';
import { DevToolsBar } from './component/devtools-bar.mjs';
import { Reconnecting } from './component/reconnecting.mjs';
import { MigrationOverlay } from './component/migration-overlay.mjs';
import { DataProvider, useData } from './context/data.mjs';
import { SessionTabsProvider, useSessionTabs } from './context/session-tabs.mjs';
import { LocationProvider, useLocation } from './context/location.mjs';
import { LocalProvider, useLocal } from './context/local.mjs';
import { PermissionProvider } from './context/permission.mjs';
import { DialogModel, openAfterSignIn } from './component/dialog-model.mjs';
import { useConnected } from './component/use-connected.mjs';
import { DialogMcp } from './component/dialog-mcp.mjs';
import { DialogUsage } from './component/usage.mjs';
import { DialogStatus } from './component/dialog-status.mjs';
import { DialogConfig } from './component/dialog-config.mjs';
import { DialogDebug } from './component/dialog-debug.mjs';
import { DialogPair } from './component/dialog-pair.mjs';
import { DialogHighlights } from './component/dialog-highlights.mjs';
import { claim } from './util/highlights.mjs';
import { DialogThemeList } from './component/dialog-theme-list.mjs';
import { DialogHelp } from './ui/dialog-help.mjs';
import { DialogAgent } from './component/dialog-agent.mjs';
import { DialogSessionList } from './component/dialog-session-list.mjs';
import { moveOpenSession, DialogOpenKey, DialogOpen } from './component/dialog-open.mjs';
import { SessionTabs } from './component/session-tabs.mjs';
import { SESSION_SIDEBAR_WIDTH, clampSessionTabsWidth, sessionTabsFitVertically } from './ui/layout.mjs';
import { createPaneResize } from './ui/pane-resize.mjs';
import { PaneResizeHandle } from './ui/pane-resize-handle.mjs';
import { clickedLink } from './ui/link.mjs';
import { ThemeErrorToast } from './component/theme-error-toast.mjs';
import { ThemeProvider, createThemeSource, useTheme, useThemes } from './context/theme.mjs';
import { Home } from './routes/home.mjs';
import { PromptHistoryProvider } from './prompt/history.mjs';
import { FrecencyProvider } from './prompt/frecency.mjs';
import { PromptStashProvider } from './prompt/stash.mjs';
import { ToastProvider, useToast, Toast } from './ui/toast.mjs';
import { isFallbackTitle } from '../../util/src/session-title-fallback.mjs';
import { parse } from './util/model.mjs';
import { ArgsProvider, useArgs } from './context/args.mjs';
import { openUrl } from '../../util/src/open.mjs';
import { PromptRefProvider, usePromptRef } from './context/prompt.mjs';
import { resolve, ConfigProvider, useConfig } from './config/index.mjs';
import { newSessionLocation } from './config/new-session-location.mjs';
import { UpdateNotificationProvider, useUpdateNotification } from './context/update-notification.mjs';
import { PluginProvider, usePlugin } from './plugin/context.mjs';
import { localPluginDirectories } from './plugin/discovery.mjs';
import { PluginRoute, Slot } from './plugin/render.mjs';
import { CommandPaletteDialog } from './component/command-palette.mjs';
import { Keymap, COMMAND_PALETTE_COMMAND } from './context/keymap.mjs';
import { DialogVariant } from './component/dialog-variant.mjs';
import { DialogSpeed } from './component/dialog-speed.mjs';
import { destroyRenderer, setTerminalTitle } from './util/renderer.mjs';
import { cliErrorMessage, errorFormat } from './util/error.mjs';
import { AttentionProvider } from './context/attention.mjs';
import { StorageProvider, useStorage } from './context/storage.mjs';
import { SessionTerminalsProvider } from './context/session-terminals.mjs';
import { ClientMcp } from './context/client-mcp.mjs';
import { PanelProvider, usePanel } from './context/panel.mjs';
import { SessionFrame } from './component/session-frame.mjs';
import { createTuiClipboard } from './clipboard.mjs';
import { createCliRenderer2, CliRenderEvents2, MouseButton2, getTreeSitterClient2 } from '../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { fn, tryPromise, map, catch as catch_, promise, scoped, gen, acquireRelease, succeed, sync, addFinalizer } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make as make$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Latch.mjs';

const appGlobalBindingCommands = ["session.list", "session.new", "open.menu", "terminal.suspend"];
const sessionTabBindingCommands = ["session.tab.next", "session.tab.previous", "session.tab.next_unread", "session.tab.previous_unread", "session.tab.close", "session.tab.reopen", "session.tab.select.1", "session.tab.select.2", "session.tab.select.3", "session.tab.select.4", "session.tab.select.5", "session.tab.select.6", "session.tab.select.7", "session.tab.select.8", "session.tab.select.9", "session.tab.select.10"];
const pinnedSessionBindingCommands = ["session.quick_switch.1", "session.quick_switch.2", "session.quick_switch.3", "session.quick_switch.4", "session.quick_switch.5", "session.quick_switch.6", "session.quick_switch.7", "session.quick_switch.8", "session.quick_switch.9"];
const appBindingCommands = ["command.palette.show", "model.list", "model.cycle_recent", "model.cycle_recent_reverse", "model.cycle_favorite", "model.cycle_favorite_reverse", "agent.list", "mcp.list", "usage.show", "agent.cycle", "agent.cycle.reverse", "variant.cycle", "variant.list", "speed.cycle", "speed.list", "provider.connect", "opencode.settings", "opencode.status", "opencode.update", "server.pair", "service.restart", "location.reload", "opencode.debug", "theme.switch", "theme.switch_mode", "theme.mode.lock", "help.show", "docs.open", "diff.open", "app.debug", "app.console", "terminal.title.toggle", "app.toggle.animations", "app.toggle.file_context", "app.toggle.diffwrap", "app.toggle.paste_summary"];
const run = fn("Tui.run")(function* (input) {
  const log = input.log ?? (() => {
  });
  const global$1 = yield* Service;
  const config = resolve(yield* tryPromise(() => input.config.get()), {
    terminalSuspend: process.platform !== "win32"
  });
  const headers = Service$1.headers(input.server.endpoint);
  const options = {
    baseUrl: input.server.endpoint.url,
    headers,
    fetch: noTimeoutFetch
  };
  const api = make(options);
  const location = yield* tryPromise(() => api.file.list({
    location: {
      directory: process.cwd()
    }
  })).pipe(map((response) => response.location), catch_(() => tryPromise(() => api.location.get())));
  const directory = location.directory;
  const pluginDirectories = yield* promise(() => localPluginDirectories(process.cwd(), global$1.config));
  const handoff = input.terminalHandoff ? yield* promise(input.terminalHandoff) : void 0;
  const managed = input.server.service;
  const service = managed ? {
    reconnect: async (signal) => {
      const endpoint = await managed.reconnect(signal);
      const next = {
        baseUrl: endpoint.url,
        headers: Service$1.headers(endpoint),
        fetch: noTimeoutFetch
      };
      return {
        api: make(next),
        url: endpoint.url,
        headers: next.headers
      };
    },
    restart: managed.restart
  } : void 0;
  const exit = {
    session: void 0,
    updatedVersion: void 0,
    reason: void 0
  };
  const result = yield* scoped(gen(function* () {
    const options2 = {
      externalOutputMode: "passthrough",
      targetFps: 60,
      gatherStats: false,
      exitOnCtrlC: false,
      useKittyKeyboard: {},
      autoFocus: false,
      openConsoleOnError: false,
      useMouse: config.mouse,
      consoleOptions: {
        keyBindings: [{
          name: "y",
          ctrl: true,
          action: "copy-selection"
        }]
      }
    };
    const renderer = yield* gen(function* () {
      if (handoff) {
        handoff.renderer.useMouse = options2.useMouse;
        return yield* acquireRelease(succeed(handoff.renderer), (renderer2) => promise(async () => {
          destroyRenderer(renderer2);
          await renderer2.closed.catch(() => {
          });
        }));
      }
      if (process.env.OPENCODE_DRIVE) {
        const {
          Drive
        } = yield* promise(() => import('../../simulation/src/frontend/simulation.mjs'));
        return yield* Drive.create(options2, input.app.version);
      }
      return yield* acquireRelease(tryPromise({
        try: () => createCliRenderer2(options2),
        catch: (error) => error instanceof Error ? error : new Error(String(error))
      }), (renderer2) => promise(async () => {
        destroyRenderer(renderer2);
        await renderer2.closed.catch(() => {
        });
      }));
    });
    renderer.setMaxListeners(15);
    const clipboard = yield* acquireRelease(sync(() => createTuiClipboard(renderer)), (clipboard2) => tryPromise(() => clipboard2.dispose()).pipe(catch_((error) => sync(() => log("error", "Failed to dispose TUI clipboard", {
      error
    })))));
    const finalizers = /* @__PURE__ */ new Set();
    yield* addFinalizer(() => promise(async () => {
      const results = await Promise.allSettled([...finalizers].reverse().map((finalizer) => finalizer()));
      results.filter((result2) => result2.status === "rejected").forEach((result2) => log("error", "Failed to dispose TUI resource", {
        error: result2.reason
      }));
    }));
    const shutdown = yield* make$1();
    const onSighup = () => destroyRenderer(renderer);
    yield* acquireRelease(sync(() => process.on("SIGHUP", onSighup)), () => sync(() => process.off("SIGHUP", onSighup)));
    renderer.once("destroy", () => shutdown.openUnsafe());
    yield* tryPromise(async () => {
      const mode = handoff?.mode ?? await renderer.waitForThemeMode(1e3) ?? "dark";
      if (renderer.isDestroyed) return;
      await render(() => {
        return createComponent2(LogProvider, {
          log,
          get children() {
            return createComponent2(ExitProvider, {
              exit: (reason) => {
                if (renderer.isDestroyed) return;
                exit.reason = reason;
                destroyRenderer(renderer);
              },
              get children() {
                return createComponent2(EpilogueProvider, {
                  value: {
                    session: (value) => exit.session = value,
                    updatedVersion: (version) => exit.updatedVersion = version
                  },
                  get children() {
                    return createComponent2(TuiAppProvider, {
                      get value() {
                        return input.app;
                      },
                      get children() {
                        return createComponent2(ErrorBoundary, {
                          fallback: (error, reset) => createComponent2(ClipboardProvider, {
                            value: clipboard,
                            get children() {
                              return createComponent2(ErrorComponent, {
                                error,
                                reset,
                                mode
                              });
                            }
                          }),
                          get children() {
                            return createComponent2(TuiPathsProvider, {
                              get value() {
                                return {
                                  cwd: process.cwd(),
                                  home: global$1.home,
                                  state: global$1.state,
                                  worktree: global$1.data + "/worktree"
                                };
                              },
                              get children() {
                                return createComponent2(StorageProvider, {
                                  get children() {
                                    return createComponent2(TuiLifecycleProvider, {
                                      value: {
                                        add(finalizer) {
                                          finalizers.add(finalizer);
                                          return () => finalizers.delete(finalizer);
                                        }
                                      },
                                      get children() {
                                        return createComponent2(TuiTerminalEnvironmentProvider, {
                                          get value() {
                                            return {
                                              platform: process.platform,
                                              variables: input.environment,
                                              localServer: input.server.local
                                            };
                                          },
                                          get children() {
                                            return createComponent2(TuiStartupProvider, {
                                              get value() {
                                                return {
                                                  initialRoute: process.env.OPENCODE_STORY ? {
                                                    type: "plugin",
                                                    id: "opencode.storybook",
                                                    name: "storybook",
                                                    // OPENCODE_STORY=1 opens the index; any other value opens that story.
                                                    data: process.env.OPENCODE_STORY === "1" ? void 0 : {
                                                      story: process.env.OPENCODE_STORY
                                                    }
                                                  } : process.env.OPENCODE_ROUTE ? JSON.parse(process.env.OPENCODE_ROUTE) : void 0,
                                                  skipInitialLoading: Boolean(process.env.OPENCODE_FAST_BOOT)
                                                };
                                              },
                                              get children() {
                                                return createComponent2(ClipboardProvider, {
                                                  value: clipboard,
                                                  get children() {
                                                    return createComponent2(ArgsProvider, mergeProps3(() => input.args, {
                                                      get children() {
                                                        return createComponent2(ConfigProvider, {
                                                          config,
                                                          get service() {
                                                            return input.config;
                                                          },
                                                          get options() {
                                                            return {
                                                              terminalSuspend: process.platform !== "win32"
                                                            };
                                                          },
                                                          get children() {
                                                            return createComponent2(Keymap.Provider, {
                                                              get children() {
                                                                return createComponent2(ToastProvider, {
                                                                  get children() {
                                                                    return createComponent2(RouteProvider, {
                                                                      get initialRoute() {
                                                                        return input.args.continue ? {
                                                                          type: "session",
                                                                          sessionID: "dummy"
                                                                        } : void 0;
                                                                      },
                                                                      get children() {
                                                                        return createComponent2(ClientProvider, {
                                                                          api,
                                                                          get url() {
                                                                            return input.server.endpoint.url;
                                                                          },
                                                                          headers,
                                                                          service,
                                                                          get children() {
                                                                            return createComponent2(PermissionProvider, {
                                                                              get children() {
                                                                                return createComponent2(DataProvider, {
                                                                                  directory,
                                                                                  get children() {
                                                                                    return createComponent2(LocationProvider, {
                                                                                      get children() {
                                                                                        return createComponent2(SessionTabsProvider, {
                                                                                          get children() {
                                                                                            return createComponent2(SessionTerminalsProvider, {
                                                                                              get children() {
                                                                                                return createComponent2(ThemeProvider, {
                                                                                                  mode,
                                                                                                  get source() {
                                                                                                    return createThemeSource(global$1.config);
                                                                                                  },
                                                                                                  get children() {
                                                                                                    return [createComponent2(ThemeErrorToast, {}), createComponent2(ClientMcp, {}), createComponent2(LocalProvider, {
                                                                                                      get children() {
                                                                                                        return createComponent2(PromptStashProvider, {
                                                                                                          get children() {
                                                                                                            return createComponent2(DialogProvider, {
                                                                                                              get children() {
                                                                                                                return createComponent2(FrecencyProvider, {
                                                                                                                  get children() {
                                                                                                                    return createComponent2(PromptHistoryProvider, {
                                                                                                                      get children() {
                                                                                                                        return createComponent2(PromptRefProvider, {
                                                                                                                          get children() {
                                                                                                                            return createComponent2(EditorContextProvider, {
                                                                                                                              get children() {
                                                                                                                                return createComponent2(AttentionProvider, {
                                                                                                                                  get children() {
                                                                                                                                    return createComponent2(UpdateNotificationProvider, {
                                                                                                                                      get updater() {
                                                                                                                                        return input.updater;
                                                                                                                                      },
                                                                                                                                      get children() {
                                                                                                                                        return createComponent2(PanelProvider, {
                                                                                                                                          get children() {
                                                                                                                                            return createComponent2(PluginProvider, {
                                                                                                                                              get packages() {
                                                                                                                                                return input.packages;
                                                                                                                                              },
                                                                                                                                              directories: pluginDirectories,
                                                                                                                                              get children() {
                                                                                                                                                return createComponent2(App, {});
                                                                                                                                              }
                                                                                                                                            });
                                                                                                                                          }
                                                                                                                                        });
                                                                                                                                      }
                                                                                                                                    });
                                                                                                                                  }
                                                                                                                                });
                                                                                                                              }
                                                                                                                            });
                                                                                                                          }
                                                                                                                        });
                                                                                                                      }
                                                                                                                    });
                                                                                                                  }
                                                                                                                });
                                                                                                              }
                                                                                                            });
                                                                                                          }
                                                                                                        });
                                                                                                      }
                                                                                                    })];
                                                                                                  }
                                                                                                });
                                                                                              }
                                                                                            });
                                                                                          }
                                                                                        });
                                                                                      }
                                                                                    });
                                                                                  }
                                                                                });
                                                                              }
                                                                            });
                                                                          }
                                                                        });
                                                                      }
                                                                    });
                                                                  }
                                                                });
                                                              }
                                                            });
                                                          }
                                                        });
                                                      }
                                                    }));
                                                  }
                                                });
                                              }
                                            });
                                          }
                                        });
                                      }
                                    });
                                  }
                                });
                              }
                            });
                          }
                        });
                      }
                    });
                  }
                });
              }
            });
          }
        });
      }, renderer);
      if (handoff) {
        renderer.once(CliRenderEvents2.FRAME, handoff.complete);
        renderer.requestRender();
      }
    });
    yield* shutdown.await;
    return {
      session: exit.session,
      updatedVersion: exit.updatedVersion,
      reason: exit.reason
    };
  }));
  yield* sync(() => {
    if (result.reason !== void 0) process.stderr.write((cliErrorMessage(result.reason) ?? errorFormat(result.reason)) + "\n");
    const text = epilogue({
      session: result.session,
      updatedVersion: result.updatedVersion
    });
    if (text) process.stdout.write(text + "\n");
  });
});
function App() {
  const app = useTuiApp();
  const startup = useTuiStartup();
  const config = useConfig();
  const devtools = createMemo(() => config.data.debug?.devtools ?? app.channel === "local");
  const route = useRoute();
  const dimensions = useTerminalDimensions();
  const renderer = useRenderer();
  const dialog = useDialog();
  const local = useLocal();
  const sessionTabs = useSessionTabs();
  const panels = usePanel();
  const keymap = Keymap.use();
  const event = useEvent();
  const client = useClient();
  const toast = useToast();
  const updater = useUpdateNotification();
  const theme = useTheme();
  const {
    mode,
    supports,
    setMode,
    locked,
    lock,
    unlock,
    afterPaint
  } = useThemes();
  const data = useData();
  const location = useLocation();
  const exit = useExit();
  const promptRef = usePromptRef();
  const plugins = usePlugin();
  const clipboard = useClipboard();
  const terminalEnvironment = useTuiTerminalEnvironment();
  let paletteTimer;
  let disposed = false;
  const warmHighlighter = async () => {
    if (disposed) return;
    const client2 = getTreeSitterClient2();
    await client2.initialize();
    for (const filetype of ["markdown", "markdown_inline"]) {
      if (disposed) return;
      await client2.preloadParser(filetype);
    }
  };
  const afterFrame = () => {
    paletteTimer = setTimeout(() => {
      afterPaint();
      warmHighlighter().catch(() => {
      });
    }, 50);
  };
  onMount(() => renderer.once(CliRenderEvents2.FRAME, afterFrame));
  onCleanup(() => {
    disposed = true;
    renderer.off(CliRenderEvents2.FRAME, afterFrame);
    if (paletteTimer) clearTimeout(paletteTimer);
  });
  createEffect(() => {
    if (client.connection.status() !== "connected") return;
    if (route.data.type !== "session") return;
    const session = data.session.get(route.data.sessionID);
    if (!session) return;
    if (data.session.creating(session.id)) return;
    if (terminalEnvironment.variables === void 0) return;
    void client.api.session.environment({
      sessionID: session.id,
      variables: terminalEnvironment.variables
    }).catch(toast.error);
  });
  const [layout, updateLayout] = useStorage().store("layout", {
    initial: {
      verticalTabsWidth: SESSION_SIDEBAR_WIDTH
    }
  });
  const tabsResize = createPaneResize({
    value: () => layout.verticalTabsWidth ?? SESSION_SIDEBAR_WIDTH,
    defaultValue: () => SESSION_SIDEBAR_WIDTH,
    clamp: (width) => clampSessionTabsWidth(width, dimensions().width),
    fromMouse: (event2) => event2.x + 1,
    contains: (event2, width) => event2.x >= width - 1 && event2.x <= width,
    onCommit: (width) => {
      void updateLayout((draft) => {
        draft.verticalTabsWidth = width;
      }).catch((error) => console.error("Failed to persist TUI layout", error));
    }
  });
  const [openSessions, setOpenSessions] = createSignal([]);
  const mcpAlerted = {};
  createEffect(() => {
    for (const server of data.location.mcp.server.list() ?? []) {
      const status = server.status;
      if (status.status !== "failed" && status.status !== "needs_auth") {
        delete mcpAlerted[server.name];
        continue;
      }
      if (mcpAlerted[server.name] === status.status) continue;
      mcpAlerted[server.name] = status.status;
      if (status.status === "needs_auth") toast.show({
        variant: "warning",
        title: "MCP server needs authentication",
        message: `Connect "${server.name}" to use its tools.`,
        action: {
          label: "Open MCP servers",
          run: () => keymap.dispatch("mcp.list")
        }
      });
      else toast.show({
        variant: "error",
        title: `MCP server failed: ${server.name}`,
        message: "Run /mcps to view details.",
        action: {
          label: "Open MCP servers",
          run: () => keymap.dispatch("mcp.list")
        }
      });
    }
  });
  const copyOnSelectEnabled = () => (config.data.terminal?.copy ?? (process.platform === "win32" ? "manual" : "select")) === "select";
  const offSelectionKeys = keymap.intercept("key", ({
    event: event2
  }) => {
    handleSelectionKey(renderer, toast, event2, clipboard, copyOnSelectEnabled());
  }, {
    priority: 101
  });
  onCleanup(() => {
    offSelectionKeys();
  });
  renderer.console.onCopySelection = async (text) => {
    if (!text || text.length === 0) return;
    await clipboard.write(text).then(() => toast.show({
      message: "Copied to clipboard",
      variant: "info"
    })).catch(toast.error);
    renderer.clearSelection();
  };
  const terminalTitleEnabled = () => config.data.terminal?.title ?? true;
  const pasteSummaryEnabled = () => config.data.prompt?.paste !== "full";
  const tabsVertical = () => config.data.tabs.layout === "vertical" && sessionTabsFitVertically(dimensions().width, tabsResize.size());
  const tabsAvailable = () => sessionTabs.enabled() && sessionTabs.tabs().length > 0 && route.data.type !== "plugin";
  const fullscreenPanel = () => route.data.type === "session" && panels.current()?.sessionID === route.data.sessionID && panels.presentation() === "fullscreen";
  const tabsVisible = () => tabsAvailable() && !fullscreenPanel();
  const verticalTabsVisible = () => tabsVisible() && tabsVertical();
  createEffect(() => panels.setWidth(dimensions().width - (tabsAvailable() && tabsVertical() ? tabsResize.size() : 0)));
  createEffect(() => {
    const current = panels.current();
    if (!current || route.data.type === "session" && route.data.sessionID === current.sessionID) return;
    panels.close();
  });
  createEffect(() => {
    renderer.useMouse = config.data.mouse;
  });
  let active;
  createEffect(() => {
    const session = route.data.type === "session" ? data.session.get(route.data.sessionID) : void 0;
    if (session) active = {
      id: session.id,
      title: session.title
    };
    if (!terminalTitleEnabled()) return;
    if (route.data.type === "home") {
      setTerminalTitle(renderer, "OpenCode");
      return;
    }
    if (route.data.type === "session") {
      const title = session?.title;
      if (!title || isFallbackTitle(title)) {
        setTerminalTitle(renderer, "OpenCode");
        return;
      }
      setTerminalTitle(renderer, `OC | ${title.length > 40 ? title.slice(0, 37) + "…" : title}`);
      return;
    }
    if (route.data.type === "plugin") {
      setTerminalTitle(renderer, `OC | ${route.data.name}`);
    }
  });
  const args = useArgs();
  const startupText = args.sessionID || args.continue ? args.takePrompt() : void 0;
  const startupPrompt = startupText ? {
    text: startupText,
    files: [],
    agents: [],
    pasted: []
  } : void 0;
  onMount(() => {
    batch(() => {
      if (args.agent) local.agent.set(args.agent);
      if (args.model) {
        const {
          providerID,
          modelID
        } = parse(args.model);
        if (!providerID || !modelID) return toast.show({
          variant: "warning",
          message: `Invalid model format: ${args.model}`,
          duration: 3e3
        });
        local.model.set({
          providerID,
          modelID
        }, {
          recent: true
        });
      }
      if (args.sessionID && !args.fork) {
        route.navigate({
          type: "session",
          sessionID: args.sessionID,
          prompt: startupPrompt
        });
      }
    });
  });
  let continued = false;
  createEffect(() => {
    if (continued || !args.continue) return;
    continued = true;
    const location2 = data.location.default();
    void client.api.session.list({
      limit: 1,
      order: "desc",
      parentID: null,
      archived: false,
      directory: location2.directory
    }).then((response) => {
      const match = response.data[0]?.id;
      if (!match) return;
      if (!args.fork) {
        route.navigate({
          type: "session",
          sessionID: match,
          prompt: startupPrompt
        });
        return;
      }
      void client.api.session.fork({
        sessionID: match
      }).then((result) => route.navigate({
        type: "session",
        sessionID: result.id,
        prompt: startupPrompt
      })).catch(toast.error);
    }).catch(toast.error);
  });
  let forked = false;
  createEffect(() => {
    if (forked || !args.sessionID || !args.fork) return;
    forked = true;
    void client.api.session.fork({
      sessionID: args.sessionID
    }).then((result) => route.navigate({
      type: "session",
      sessionID: result.id,
      prompt: startupPrompt
    })).catch(toast.error);
  });
  const storage = useStorage();
  const paths = useTuiPaths();
  let highlighted = false;
  createEffect(() => {
    if (highlighted || !plugins.ready() || client.connection.status() !== "connected") return;
    highlighted = true;
    const items = app.highlights ?? [];
    if (config.data.highlights === false) return;
    if (route.data.type !== "home" || dialog.stack.length > 0 || promptRef.current?.current.text) return;
    if (args.prompt || args.continue || args.sessionID || args.newSessionID) return;
    if (process.env.OPENCODE_DRIVE || process.env.OPENCODE_STORY || process.env.OPENCODE_ROUTE) return;
    void claim(storage, {
      version: app.version,
      count: items.length,
      history: existsSync(path__default.join(paths.state, "prompt-history.jsonl"))
    }).then((show) => {
      if (show && dialog.stack.length === 0) dialog.replace(() => createComponent2(DialogHighlights, {
        get version() {
          return app.version;
        },
        items
      }));
    }).catch(toast.error);
  });
  const connected = useConnected();
  const appCommands = createMemo(() => [
    {
      name: COMMAND_PALETTE_COMMAND,
      title: "Show command palette",
      category: "System",
      palette: void 0,
      run: () => {
        dialog.replace(() => createComponent2(CommandPaletteDialog, {}));
      }
    },
    {
      name: "session.list",
      title: "Switch session",
      category: "Session",
      suggested: data.session.list().length > 0,
      slash: {
        name: "sessions",
        aliases: ["resume", "continue"]
      },
      run: () => {
        dialog.replace(() => createComponent2(DialogSessionList, {}));
      }
    },
    {
      name: "session.new",
      title: "New session",
      suggested: route.data.type === "session",
      category: "Session",
      slash: {
        name: "new"
      },
      run: () => {
        const model = local.model.current();
        const agent = local.agent.current();
        const current = route.data.type === "session" ? data.session.get(route.data.sessionID)?.location ?? location.ref : void 0;
        route.navigate({
          type: "home",
          location: newSessionLocation(config.data.session.new_location, data.location.default().directory, current, location.error?.location)
        });
        if (agent) local.agent.set(agent.id);
        if (model) local.model.set(model);
        dialog.clear();
      }
    },
    {
      name: "session.clear",
      title: "Clear session",
      category: "Session",
      slash: {
        name: "clear"
      },
      run: () => {
        const model = local.model.current();
        const agent = local.agent.current();
        const current = route.data.type === "session" ? data.session.get(route.data.sessionID)?.location ?? location.ref : void 0;
        sessionTabs.close();
        route.navigate({
          type: "home",
          location: newSessionLocation(config.data.session.new_location, data.location.default().directory, current, location.error?.location)
        });
        if (agent) local.agent.set(agent.id);
        if (model) local.model.set(model);
        dialog.clear();
      }
    },
    {
      name: "open.menu",
      title: "Open session or project",
      category: "Session",
      slash: {
        name: "open",
        aliases: ["projects", "project"]
      },
      run: () => {
        if (dialog.key === DialogOpenKey) return;
        dialog.replace(() => createComponent2(DialogOpen, {
          get sessions() {
            return openSessions();
          },
          onLoad: setOpenSessions
        }), void 0, {
          key: DialogOpenKey,
          size: "large"
        });
      }
    },
    ...Array.from({
      length: 9
    }, (_, i) => ({
      name: `session.quick_switch.${i + 1}`,
      title: `Switch to session in quick slot ${i + 1}`,
      category: "Session",
      palette: void 0,
      enabled: () => !sessionTabs.enabled(),
      run: () => local.session.quickSwitch(i + 1)
    })),
    {
      name: "session.tab.next",
      title: "Next tab",
      category: "Session",
      palette: void 0,
      enabled: sessionTabs.enabled,
      run: () => sessionTabs.cycle(1)
    },
    {
      name: "session.tab.previous",
      title: "Previous tab",
      category: "Session",
      palette: void 0,
      enabled: sessionTabs.enabled,
      run: () => sessionTabs.cycle(-1)
    },
    {
      name: "session.tab.next_unread",
      title: "Next unread tab",
      category: "Session",
      palette: void 0,
      enabled: sessionTabs.enabled,
      run: () => sessionTabs.cycleUnread(1)
    },
    {
      name: "session.tab.previous_unread",
      title: "Previous unread tab",
      category: "Session",
      palette: void 0,
      enabled: sessionTabs.enabled,
      run: () => sessionTabs.cycleUnread(-1)
    },
    {
      name: "session.tab.close",
      title: "Close tab",
      category: "Session",
      enabled: sessionTabs.enabled,
      run: () => sessionTabs.close()
    },
    {
      name: "session.tab.reopen",
      title: "Reopen closed tab",
      category: "Session",
      enabled: sessionTabs.enabled,
      run: () => sessionTabs.reopen()
    },
    ...Array.from({
      length: 10
    }, (_, i) => ({
      name: `session.tab.select.${i + 1}`,
      title: `Switch to tab ${i + 1}`,
      category: "Session",
      palette: void 0,
      enabled: sessionTabs.enabled,
      run: () => sessionTabs.selectIndex(i)
    })),
    {
      name: "model.list",
      title: "Switch model",
      suggested: true,
      category: "Agent",
      slash: {
        name: "models"
      },
      run: () => {
        dialog.replace(() => createComponent2(DialogModel, {}));
      }
    },
    {
      name: "model.cycle_recent",
      title: "Model cycle",
      category: "Agent",
      palette: void 0,
      run: () => {
        local.model.cycle(1);
      }
    },
    {
      name: "model.cycle_recent_reverse",
      title: "Model cycle reverse",
      category: "Agent",
      palette: void 0,
      run: () => {
        local.model.cycle(-1);
      }
    },
    {
      name: "model.cycle_favorite",
      title: "Favorite cycle",
      category: "Agent",
      palette: void 0,
      run: () => {
        local.model.cycleFavorite(1);
      }
    },
    {
      name: "model.cycle_favorite_reverse",
      title: "Favorite cycle reverse",
      category: "Agent",
      palette: void 0,
      run: () => {
        local.model.cycleFavorite(-1);
      }
    },
    {
      name: "agent.list",
      title: "Switch agent",
      category: "Agent",
      slash: {
        name: "agents"
      },
      run: () => {
        dialog.replace(() => createComponent2(DialogAgent, {}));
      }
    },
    {
      name: "usage.show",
      title: "View usage",
      category: "Agent",
      slash: {
        name: "usage"
      },
      run: () => {
        dialog.replace(() => createComponent2(DialogUsage, {}));
      }
    },
    {
      name: "mcp.list",
      title: "MCP servers",
      category: "Agent",
      slash: {
        name: "mcps"
      },
      run: () => {
        dialog.replace(() => createComponent2(DialogMcp, {}));
      }
    },
    {
      name: "agent.cycle",
      title: "Agent cycle",
      category: "Agent",
      palette: void 0,
      run: () => {
        local.agent.move(1);
      }
    },
    {
      name: "variant.cycle",
      title: "Variant cycle",
      category: "Agent",
      run: () => {
        local.model.variant.cycle();
      }
    },
    {
      name: "variant.list",
      title: "Switch model variant",
      category: "Agent",
      palette: local.model.variant.list().length === 0 ? void 0 : true,
      slash: {
        name: "variants",
        aliases: ["thinking", "effort"]
      },
      run: () => {
        if (local.model.variant.list().length === 0) {
          return toast.show({
            title: "No variants available",
            message: "The current model does not support any variants.",
            variant: "info"
          });
        }
        dialog.replace(() => createComponent2(DialogVariant, {}));
      }
    },
    // Only for a model that has other speeds, so nothing about speeds shows for the rest.
    ...local.model.speed.list().length > 0 ? [{
      name: "speed.cycle",
      title: "Speed cycle",
      category: "Agent",
      run: () => {
        local.model.speed.cycle();
      }
    }, {
      name: "speed.list",
      title: "Switch model speed",
      category: "Agent",
      slash: {
        name: "speed",
        aliases: ["fast"]
      },
      run: () => {
        dialog.replace(() => createComponent2(DialogSpeed, {}));
      }
    }] : [],
    {
      name: "agent.cycle.reverse",
      title: "Agent cycle reverse",
      category: "Agent",
      palette: void 0,
      run: () => {
        local.agent.move(-1);
      }
    },
    {
      name: "provider.connect",
      title: "Connect an integration",
      suggested: !connected(),
      slash: {
        name: "connect",
        aliases: ["login", "auth"]
      },
      run: () => {
        dialog.replace(() => createComponent2(DialogIntegration, {
          onConnected: (integrationID) => openAfterSignIn(local, dialog, integrationID)
        }));
      },
      category: "Integration"
    },
    ...app.highlights?.length ? [{
      name: "opencode.highlights",
      title: "Show release highlights",
      slash: {
        name: "highlights"
      },
      run: () => dialog.replace(() => createComponent2(DialogHighlights, {
        get version() {
          return app.version;
        },
        get items() {
          return app.highlights ?? [];
        }
      })),
      category: "System"
    }] : [],
    {
      name: "opencode.settings",
      title: "Open settings",
      suggested: true,
      slash: {
        name: "settings"
      },
      run: () => {
        dialog.replace(() => createComponent2(DialogConfig, {}));
      },
      category: "System"
    },
    {
      name: "opencode.status",
      title: "View status",
      slash: {
        name: "status"
      },
      run: () => {
        dialog.replace(() => createComponent2(DialogStatus, {}));
      },
      category: "System"
    },
    ...updater.open ? [{
      name: "opencode.update",
      title: "Update OpenCode",
      slash: {
        name: "update"
      },
      run: () => updater.open?.("manual"),
      category: "System"
    }] : [],
    {
      name: "server.pair",
      title: "Pair device",
      slash: {
        name: "pair",
        aliases: ["web"]
      },
      run: () => {
        dialog.replace(() => createComponent2(DialogPair, {}));
      },
      category: "System"
    },
    ...client.restart ? [{
      name: "service.restart",
      title: "Restart service",
      slash: {
        name: "restart"
      },
      run: async () => {
        const restart = client.restart;
        if (!restart) return;
        dialog.clear();
        toast.show({
          variant: "info",
          message: "Restarting service…",
          duration: 3e4
        });
        await restart().then(() => toast.show({
          variant: "success",
          message: "Service restarted"
        })).catch(toast.error);
      },
      category: "System"
    }] : [],
    {
      name: "location.reload",
      title: "Reload configuration",
      slash: {
        name: "reload"
      },
      run: async () => {
        dialog.clear();
        toast.show({
          variant: "info",
          message: "Reloading configuration…",
          duration: 3e4
        });
        await client.api.location.reload().then(() => {
          toast.show({
            variant: "success",
            message: "Configuration reloaded"
          });
        }).catch(toast.error);
      },
      category: "System"
    },
    {
      name: "opencode.debug",
      title: "View debug info",
      slash: {
        name: "debug"
      },
      run: () => {
        dialog.replace(() => createComponent2(DialogDebug, {}));
      },
      category: "System"
    },
    {
      name: "theme.switch",
      title: "Switch theme",
      slash: {
        name: "themes"
      },
      run: () => {
        dialog.replace(() => createComponent2(DialogThemeList, {}));
      },
      category: "System"
    },
    {
      name: "theme.switch_mode",
      title: mode() === "dark" ? "Switch to light mode" : "Switch to dark mode",
      palette: void 0,
      enabled: () => supports(mode() === "dark" ? "light" : "dark"),
      run: () => {
        setMode(mode() === "dark" ? "light" : "dark");
        dialog.clear();
      },
      category: "System"
    },
    {
      name: "theme.mode.lock",
      title: locked() ? "Unlock theme mode" : "Lock theme mode",
      palette: void 0,
      run: () => {
        if (locked()) unlock();
        else lock();
        dialog.clear();
      },
      category: "System"
    },
    {
      name: "help.show",
      title: "Help",
      slash: {
        name: "help"
      },
      run: () => {
        dialog.replace(() => createComponent2(DialogHelp, {}));
      },
      category: "System"
    },
    {
      name: "docs.open",
      title: "Open docs",
      run: () => {
        openUrl("https://opencode.ai/docs").catch(() => {
        });
        dialog.clear();
      },
      category: "System"
    },
    {
      name: "app.exit",
      title: "Exit the app",
      slash: {
        name: "exit",
        aliases: ["quit", "q"]
      },
      run: () => exit(),
      category: "System"
    },
    {
      name: "app.debug",
      title: "Toggle debug panel",
      category: "System",
      palette: void 0,
      run: () => {
        renderer.toggleDebugOverlay();
        dialog.clear();
      }
    },
    {
      name: "app.console",
      title: "Toggle console",
      category: "System",
      run: () => {
        renderer.console.toggle();
        dialog.clear();
      }
    },
    {
      name: "terminal.suspend",
      title: "Suspend terminal",
      category: "System",
      palette: void 0,
      enabled: process.platform !== "win32",
      run: async () => {
        await renderer.suspend();
        process.once("SIGCONT", () => renderer.resume());
        process.kill(0, "SIGTSTP");
      }
    },
    {
      name: "terminal.title.toggle",
      title: terminalTitleEnabled() ? "Disable terminal title" : "Enable terminal title",
      category: "System",
      palette: void 0,
      run: () => {
        const next = !terminalTitleEnabled();
        if (!next) setTerminalTitle(renderer, "");
        void config.update((draft) => {
          draft.terminal = {
            ...draft.terminal,
            title: next
          };
        }).catch(toast.error);
        dialog.clear();
      }
    },
    {
      name: "app.toggle.animations",
      title: config.data.animations ?? true ? "Disable animations" : "Enable animations",
      category: "System",
      palette: void 0,
      run: () => {
        void config.update((draft) => {
          draft.animations = !(config.data.animations ?? true);
        }).catch(toast.error);
        dialog.clear();
      }
    },
    {
      name: "app.toggle.file_context",
      title: config.data.prompt?.editor ?? true ? "Disable file context" : "Enable file context",
      category: "System",
      palette: void 0,
      run: () => {
        void config.update((draft) => {
          draft.prompt = {
            ...draft.prompt,
            editor: !(config.data.prompt?.editor ?? true)
          };
        }).catch(toast.error);
        dialog.clear();
      }
    },
    {
      name: "app.toggle.diffwrap",
      title: (config.data.diffs?.wrap ?? "word") === "word" ? "Disable diff wrapping" : "Enable diff wrapping",
      category: "System",
      palette: void 0,
      run: () => {
        void config.update((draft) => {
          draft.diffs = {
            ...draft.diffs,
            wrap: (config.data.diffs?.wrap ?? "word") === "word" ? "none" : "word"
          };
        }).catch(toast.error);
        dialog.clear();
      }
    },
    {
      name: "app.toggle.paste_summary",
      title: pasteSummaryEnabled() ? "Disable paste summary" : "Enable paste summary",
      category: "System",
      palette: void 0,
      run: () => {
        void config.update((draft) => {
          draft.prompt = {
            ...draft.prompt,
            paste: pasteSummaryEnabled() ? "full" : "compact"
          };
        }).catch(toast.error);
        dialog.clear();
      }
    }
  ].map(({
    name,
    category,
    ...command
  }) => ({
    id: name,
    group: category,
    bind: false,
    palette: true,
    ...command
  })));
  Keymap.createLayer(() => ({
    mode: "global",
    commands: appCommands()
  }));
  Keymap.createLayer(() => ({
    bindings: appBindingCommands
  }));
  Keymap.createLayer(() => ({
    mode: "global",
    bindings: appGlobalBindingCommands
  }));
  Keymap.createLayer(() => ({
    mode: "global",
    enabled: sessionTabs.enabled,
    bindings: sessionTabBindingCommands
  }));
  Keymap.createLayer(() => ({
    mode: "global",
    enabled: () => !sessionTabs.enabled(),
    bindings: pinnedSessionBindingCommands
  }));
  Keymap.createLayer(() => ({
    enabled: () => {
      const current = promptRef.current;
      if (!current?.focused) return true;
      return current.current.text === "";
    },
    bindings: ["app.exit"]
  }));
  event.on("tui.command.execute", (evt, {
    directory
  }) => {
    if (directory !== (location.current?.directory ?? data.location.default().directory)) return;
    keymap.dispatch(evt.data.command);
  });
  event.on("tui.toast.show", (evt, {
    directory
  }) => {
    if (directory !== (location.current?.directory ?? data.location.default().directory)) return;
    toast.show({
      title: evt.data.title,
      message: evt.data.message,
      variant: evt.data.variant,
      duration: evt.data.duration
    });
  });
  event.on("tui.session.select", (evt, {
    directory
  }) => {
    if (directory !== (location.current?.directory ?? data.location.default().directory)) return;
    route.navigate({
      type: "session",
      sessionID: evt.data.sessionID
    });
  });
  event.on("session.moved", (evt) => {
    setOpenSessions((sessions) => sessions.map((session) => session.id !== evt.data.sessionID ? session : moveOpenSession(session, evt)));
  });
  event.on("session.deleted", (evt) => {
    setOpenSessions((sessions) => sessions.filter((session) => session.id !== evt.data.sessionID));
    if (route.data.type === "session" && route.data.sessionID === evt.data.sessionID) {
      const title = active?.id === evt.data.sessionID ? active.title : void 0;
      route.navigate({
        type: "home"
      });
      toast.show({
        variant: "info",
        message: title ? `Session "${title}" was deleted` : "The current session was deleted"
      });
    }
  });
  const [showReconnecting, setShowReconnecting] = createSignal(false);
  let reconnectTimer;
  createEffect(() => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = void 0;
    }
    const status = client.connection.status();
    if (status === "connected") {
      setShowReconnecting(false);
      return;
    }
    reconnectTimer = setTimeout(() => {
      reconnectTimer = void 0;
      setShowReconnecting(true);
    }, status === "reconnecting" ? 1e3 : 5e3).unref();
  });
  onCleanup(() => {
    if (reconnectTimer) clearTimeout(reconnectTimer);
  });
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("box");
    insertNode(_el$, _el$2);
    setProp(_el$, "flexDirection", "column");
    setProp(_el$, "onMouseDown", (evt) => {
      if (copyOnSelectEnabled()) return;
      if (evt.button !== MouseButton2.RIGHT) return;
      if (!copy(renderer, toast, clipboard)) return;
      evt.preventDefault();
      evt.stopPropagation();
    });
    setProp(_el$, "onMouseUp", (event2) => {
      const url = clickedLink(renderer, event2);
      if (url) return void openUrl(url).catch(toast.error);
      if (copyOnSelectEnabled()) copyOnSelectRelease(event2, renderer, toast, clipboard);
    });
    insertNode(_el$2, _el$3);
    setProp(_el$2, "flexGrow", 1);
    setProp(_el$2, "minHeight", 0);
    setProp(_el$2, "flexDirection", "row");
    setProp(_el$2, "position", "relative");
    insert(_el$2, createComponent2(Show, {
      get when() {
        return verticalTabsVisible();
      },
      get children() {
        return createComponent2(SessionTabs, {
          orientation: "vertical",
          get width() {
            return tabsResize.size();
          }
        });
      }
    }), _el$3);
    setProp(_el$3, "flexGrow", 1);
    setProp(_el$3, "minWidth", 0);
    setProp(_el$3, "flexDirection", "column");
    insert(_el$3, createComponent2(Show, {
      get when() {
        return plugins.ready();
      },
      get children() {
        return [(() => {
          var _el$4 = createElement("box");
          setProp(_el$4, "flexGrow", 1);
          setProp(_el$4, "minHeight", 0);
          setProp(_el$4, "flexDirection", "column");
          insert(_el$4, createComponent2(Show, {
            get when() {
              return memo2(() => !!tabsVisible())() && !tabsVertical();
            },
            get children() {
              return createComponent2(SessionTabs, {});
            }
          }), null);
          insert(_el$4, createComponent2(Switch, {
            get children() {
              return [createComponent2(Match, {
                get when() {
                  return route.data.type === "home";
                },
                get children() {
                  return createComponent2(Home, {});
                }
              }), createComponent2(Match, {
                get when() {
                  return route.data.type === "session";
                },
                get children() {
                  return createComponent2(Show, {
                    get when() {
                      return memo2(() => route.data.type === "session")() ? route.data.sessionID : void 0;
                    },
                    keyed: true,
                    children: (sessionID) => createComponent2(SessionFrame, {
                      sessionID,
                      get verticalTabsWidth() {
                        return memo2(() => !!verticalTabsVisible())() ? tabsResize.size() : 0;
                      }
                    })
                  });
                }
              }), createComponent2(Match, {
                get when() {
                  return route.data.type === "plugin";
                },
                get children() {
                  return createComponent2(PluginRoute, {
                    fallback: (id, name) => createComponent2(PluginRouteMissing, {
                      id,
                      name,
                      onHome: () => route.navigate({
                        type: "home"
                      })
                    })
                  });
                }
              })];
            }
          }), null);
          return _el$4;
        })(), createComponent2(Slot, {
          path: "app"
        })];
      }
    }));
    insert(_el$2, createComponent2(Show, {
      get when() {
        return verticalTabsVisible();
      },
      get children() {
        return createComponent2(PaneResizeHandle, {
          resize: tabsResize,
          get left() {
            return tabsResize.size() - 1;
          }
        });
      }
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return memo2(() => !!devtools())() && !(route.data.type === "plugin" && route.data.id === "opencode.stats");
      },
      get children() {
        return createComponent2(DevToolsBar, {});
      }
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return !startup.skipInitialLoading;
      },
      get children() {
        return createComponent2(StartupLoading, {
          get ready() {
            return plugins.ready;
          }
        });
      }
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return showReconnecting();
      },
      get children() {
        return createComponent2(Reconnecting, {
          get managed() {
            return client.restart !== void 0;
          }
        });
      }
    }), null);
    insert(_el$, createComponent2(MigrationOverlay, {}), null);
    insert(_el$, createComponent2(Toast, {}), null);
    effect((_p$) => {
      var _v$ = dimensions().width, _v$2 = dimensions().height, _v$3 = theme.background.base, _v$4 = tabsResize.onMouseDrag, _v$5 = tabsResize.onMouseDragEnd, _v$6 = tabsResize.onMouseUp;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "width", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "height", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$, "backgroundColor", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$2, "onMouseDrag", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = setProp(_el$2, "onMouseDragEnd", _v$5, _p$.i));
      _v$6 !== _p$.n && (_p$.n = setProp(_el$2, "onMouseUp", _v$6, _p$.n));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0,
      n: void 0
    });
    return _el$;
  })();
}

export { run };
