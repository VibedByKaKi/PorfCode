import { useRenderer, useTerminalDimensions, createElement, insertNode, setProp, insert, createComponent as createComponent2, effect, createTextNode, memo as memo2, TimeToFirstDraw } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path__default from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { createSignal, createMemo, createResource, onMount, Show, For, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useClient } from '../context/client.mjs';
import { useConfig } from '../config/index.mjs';
import { useData } from '../context/data.mjs';
import { useLocation } from '../context/location.mjs';
import { useRoute } from '../context/route.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useThemes, useTheme } from '../context/theme.mjs';
import { data } from '../devtools/index.mjs';
import { useDialog } from '../ui/dialog.mjs';
import { DialogExperiments } from './dialog-experiments.mjs';
import { usePlugin } from '../plugin/context.mjs';
import { errorMessage } from '../util/error.mjs';
import { CliRenderEvents2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const graphWidth = 23;
const sampleIntervalMilliseconds = 2e3;
const sampleRetentionMilliseconds = 3e4;
const statusWindowMilliseconds = 6e3;
function DevToolsBar() {
  const client = useClient();
  const config = useConfig();
  const dialog = useDialog();
  const data$1 = useData();
  const location = useLocation();
  const route = useRoute();
  const plugins = usePlugin();
  const themes = useThemes();
  const keymap = Keymap.use();
  const renderer = useRenderer();
  const dimensions = useTerminalDimensions();
  const {
    current: theme,
    mode,
    supports,
    setMode
  } = themes;
  const elevatedTheme = useTheme();
  const [panel, setPanel] = createSignal();
  const [dumping, setDumping] = createSignal(false);
  const [dumpPath, setDumpPath] = createSignal();
  const [dumpError, setDumpError] = createSignal();
  const [frontendSamples, setFrontendSamples] = createSignal([]);
  const [debugOverlay, setDebugOverlay] = createSignal(renderer.debugOverlay.enabled);
  let focus;
  const connected = createMemo(() => client.connection.status() === "connected");
  const serverIndicator = createMemo(() => connectionIndicator(client.connection.status(), client.connection.attempt()));
  const themePerformance = createMemo(() => data().find((group) => group.id === "theme-performance")?.entries ?? []);
  const groups = createMemo(() => data().filter((group) => group.id !== "theme-performance"));
  const [server] = createResource(connected, async () => {
    const info = await client.api.server.info();
    return {
      health: info,
      address: info.urls[0] ? new URL(info.urls[0]).host : "Unknown"
    };
  });
  const close = () => {
    setPanel();
    setTimeout(() => {
      if (panel() || !focus || focus.isDestroyed) return;
      focus.focus();
      focus = null;
    }, 1);
  };
  const toggle = (next) => {
    if (panel() === next) return close();
    if (!panel()) {
      focus = renderer.currentFocusedRenderable;
      focus?.blur();
    }
    setPanel(next);
  };
  const nextMode = () => mode() === "dark" ? "light" : "dark";
  const canSwitchMode = () => supports(nextMode());
  const runtime = createMemo(() => runtimeStatus(frontendSamples()));
  const timing = () => config.data.debug?.timing ?? false;
  const turnTokens = () => config.data.debug?.turn_tokens ?? false;
  const verboseTurnTokens = () => turnTokens() === "verbose";
  const offEscape = keymap.intercept("key", ({
    event
  }) => {
    if (!panel() || keymap.mode.current() !== "base") return;
    if (event.name !== "escape" && !(event.ctrl && event.name === "c")) return;
    if (renderer.getSelection()?.getSelectedText()) {
      if ((config.data.terminal?.copy ?? (process.platform === "win32" ? "manual" : "select")) !== "select") return;
      renderer.clearSelection();
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    close();
  }, {
    priority: 10
  });
  onCleanup(offEscape);
  const onDebugOverlayToggle = (enabled) => setDebugOverlay(enabled);
  renderer.on(CliRenderEvents2.DEBUG_OVERLAY_TOGGLE, onDebugOverlayToggle);
  onCleanup(() => renderer.off(CliRenderEvents2.DEBUG_OVERLAY_TOGGLE, onDebugOverlayToggle));
  onMount(() => {
    const eventLoop = monitorEventLoopDelay({
      resolution: 20
    });
    let frontendCPU = process.cpuUsage();
    let frontendTime = performance.now();
    let frontendReady = false;
    eventLoop.enable();
    const sample = () => {
      const now = performance.now();
      const cpu = process.cpuUsage(frontendCPU);
      frontendCPU = process.cpuUsage();
      setFrontendSamples((samples) => [...samples, {
        cpu: frontendReady ? cpuPercent(cpu.user + cpu.system, now - frontendTime) : 0,
        memory: process.memoryUsage().rss,
        delay: eventLoop.percentile(99) / 1e6,
        time: now
      }].filter((sample2) => sample2.time >= now - sampleRetentionMilliseconds));
      eventLoop.reset();
      frontendReady = true;
      frontendTime = now;
    };
    sample();
    const timer = setInterval(sample, sampleIntervalMilliseconds);
    onCleanup(() => {
      clearInterval(timer);
      eventLoop.disable();
    });
  });
  async function dump() {
    setDumping(true);
    setDumpPath();
    setDumpError();
    const routeData = route.data;
    const sessionID = routeData.type === "session" ? routeData.sessionID : void 0;
    const info = sessionID ? data$1.session.get(sessionID) : void 0;
    const sessionLocation = info?.location ?? (location.current ? {
      directory: location.current.directory
    } : void 0);
    const details = server();
    const backend = {
      connected: connected(),
      version: details?.health.version,
      pid: details?.health.pid,
      error: client.connection.error()
    };
    const events = await (sessionID ? (async () => {
      const events2 = [];
      for await (const event of client.api.experimental.session.log({
        sessionID,
        follow: false
      })) {
        if (event.type !== "log.synced") events2.push(event);
      }
      client.connection.internal.history().forEach((event) => {
        const index = events2.findIndex((item) => item.created > event.created);
        if (index === -1) {
          events2.push(event);
          return;
        }
        events2.splice(index, 0, event);
      });
      return events2.slice(-100);
    })().catch(() => client.connection.internal.history()) : Promise.resolve([]));
    const file = path__default.join(tmpdir(), `opencode-debug-${crypto.randomUUID()}.json`);
    const output = JSON.stringify({
      backend,
      session: sessionID ? {
        ...info,
        id: sessionID,
        projectID: info?.projectID ?? location.current?.project.id,
        location: sessionLocation,
        status: data$1.session.status(sessionID),
        pending: data$1.session.pending.list(sessionID),
        inboxIDs: data$1.session.input.list(sessionID),
        permissions: data$1.session.permission.list(sessionID) ?? [],
        forms: data$1.session.form.list(sessionID) ?? []
      } : void 0,
      events,
      mcp: {
        servers: sessionLocation ? data$1.location.mcp.server.list(sessionLocation) ?? [] : data$1.location.mcp.server.list() ?? [],
        resources: sessionLocation ? data$1.location.mcp.resource.list(sessionLocation) ?? [] : data$1.location.mcp.resource.list() ?? []
      },
      plugins: {
        ready: plugins.ready(),
        list: plugins.list().map((plugin) => ({
          name: "id" in plugin ? plugin.id : plugin.target,
          ...plugin
        }))
      },
      theme: {
        name: themes.selected,
        mode: themes.mode()
      }
    }, null, 2) + "\n";
    await open(file, "wx", 384).then((handle) => handle.writeFile(output).finally(() => handle.close())).then(() => setDumpPath(file), (error) => setDumpError(errorMessage(error)));
    setDumping(false);
  }
  return (() => {
    var _el$ = createElement("box"), _el$20 = createElement("box");
    insertNode(_el$, _el$20);
    setProp(_el$, "height", 1);
    setProp(_el$, "flexShrink", 0);
    setProp(_el$, "flexDirection", "row");
    insert(_el$, createComponent2(Show, {
      get when() {
        return panel();
      },
      get children() {
        var _el$2 = createElement("box");
        setProp(_el$2, "position", "absolute");
        setProp(_el$2, "zIndex", 2400);
        setProp(_el$2, "left", 0);
        setProp(_el$2, "bottom", 1);
        setProp(_el$2, "backgroundColor", "transparent");
        setProp(_el$2, "onMouseUp", close);
        effect((_p$) => {
          var _v$ = dimensions().width, _v$2 = Math.max(0, dimensions().height - 1);
          _v$ !== _p$.e && (_p$.e = setProp(_el$2, "width", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "height", _v$2, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$2;
      }
    }), _el$20);
    insert(_el$, createComponent2(BarItem, {
      get active() {
        return panel() === "server";
      },
      onClick: () => toggle("server"),
      get children() {
        return [(() => {
          var _el$3 = createElement("text");
          insert(_el$3, () => serverIndicator().icon);
          effect((_$p) => setProp(_el$3, "fg", panel() === "server" ? theme.text.action.primary.focused : serverIndicator().state === "connected" ? theme.text.feedback.success.base : serverIndicator().state === "disconnected" ? theme.text.feedback.error.base : theme.text.base, _$p));
          return _el$3;
        })(), (() => {
          var _el$4 = createElement("text"), _el$5 = createTextNode(` Server`);
          insertNode(_el$4, _el$5);
          effect((_$p) => setProp(_el$4, "fg", panel() === "server" ? theme.text.action.primary.focused : serverIndicator().state === "disconnected" ? theme.text.feedback.error.base : theme.text.muted, _$p));
          return _el$4;
        })(), createComponent2(Show, {
          get when() {
            return panel() === "server";
          },
          get children() {
            return createComponent2(PanelBox, {
              get children() {
                return [createComponent2(PanelTitle, {
                  children: "Server"
                }), createComponent2(Row, {
                  label: "Status",
                  get value() {
                    return memo2(() => !!connected())() ? "Connected" : client.connection.status();
                  }
                }), createComponent2(Show, {
                  get when() {
                    return client.connection.attempt() > 0;
                  },
                  get children() {
                    return createComponent2(Row, {
                      label: "Reconnect",
                      get value() {
                        return String(client.connection.attempt());
                      }
                    });
                  }
                }), createComponent2(Show, {
                  get when() {
                    return client.connection.error();
                  },
                  children: (error) => createComponent2(Row, {
                    label: "Last error",
                    get value() {
                      return error();
                    }
                  })
                }), createComponent2(Show, {
                  get when() {
                    return server();
                  },
                  children: (value) => [createComponent2(Row, {
                    label: "Version",
                    get value() {
                      return value().health.version;
                    }
                  }), createComponent2(Row, {
                    label: "PID",
                    get value() {
                      return String(value().health.pid);
                    }
                  }), createComponent2(Row, {
                    label: "Address",
                    get value() {
                      return value().address;
                    }
                  })]
                }), createComponent2(Show, {
                  get when() {
                    return server.error;
                  },
                  get children() {
                    var _el$7 = createElement("text");
                    insertNode(_el$7, createTextNode(`Server details unavailable`));
                    effect((_$p) => setProp(_el$7, "fg", elevatedTheme.text.feedback.error.base, _$p));
                    return _el$7;
                  }
                })];
              }
            });
          }
        })];
      }
    }), _el$20);
    insert(_el$, createComponent2(BarItem, {
      get active() {
        return panel() === "ui";
      },
      onClick: () => toggle("ui"),
      get children() {
        return [(() => {
          var _el$9 = createElement("text");
          insert(_el$9, () => statusIcon(runtime()));
          effect((_$p) => setProp(_el$9, "fg", panel() === "ui" ? theme.text.action.primary.focused : runtime() === "high" ? theme.text.feedback.error.base : theme.text.muted, _$p));
          return _el$9;
        })(), (() => {
          var _el$0 = createElement("text"), _el$1 = createTextNode(` UI`);
          insertNode(_el$0, _el$1);
          effect((_$p) => setProp(_el$0, "fg", panel() === "ui" ? theme.text.action.primary.focused : runtime() === "high" ? theme.text.feedback.error.base : theme.text.muted, _$p));
          return _el$0;
        })(), createComponent2(Show, {
          get when() {
            return panel() === "ui";
          },
          get children() {
            return createComponent2(PanelBox, {
              get children() {
                return [createComponent2(PanelTitle, {
                  children: "UI"
                }), createComponent2(Row, {
                  label: "Status",
                  get value() {
                    return runtime();
                  }
                }), createComponent2(ProcessStat, {
                  label: "Loop",
                  get values() {
                    return frontendSamples().map((sample) => sample.delay);
                  },
                  unit: " ms",
                  decimals: 1
                }), createComponent2(ProcessStat, {
                  label: "CPU",
                  get values() {
                    return frontendSamples().map((sample) => sample.cpu);
                  },
                  unit: "%"
                }), createComponent2(ProcessStat, {
                  label: "Memory",
                  get values() {
                    return frontendSamples().map((sample) => sample.memory / 1024 / 1024);
                  },
                  unit: " MB",
                  decimals: 0
                }), createComponent2(Action, {
                  onClick: () => renderer.toggleDebugOverlay(),
                  hoverBackground: true,
                  get children() {
                    return [memo2(() => debugOverlay() ? "[x]" : "[ ]"), " Debug overlay"];
                  }
                })];
              }
            });
          }
        })];
      }
    }), _el$20);
    insert(_el$, createComponent2(BarItem, {
      get active() {
        return panel() === "theme";
      },
      onClick: () => toggle("theme"),
      get children() {
        return [(() => {
          var _el$11 = createElement("text");
          insertNode(_el$11, createTextNode(`Theme`));
          effect((_$p) => setProp(_el$11, "fg", panel() === "theme" ? theme.text.action.primary.focused : theme.text.muted, _$p));
          return _el$11;
        })(), createComponent2(Show, {
          get when() {
            return panel() === "theme";
          },
          get children() {
            return createComponent2(PanelBox, {
              get children() {
                return [createComponent2(PanelTitle, {
                  children: "Theme"
                }), createComponent2(Row, {
                  label: "Name",
                  get value() {
                    return themes.selected;
                  }
                }), createComponent2(Row, {
                  label: "Mode",
                  get value() {
                    return mode();
                  }
                }), createComponent2(For, {
                  get each() {
                    return themePerformance();
                  },
                  children: (entry) => createComponent2(Row, {
                    get label() {
                      return entry.key;
                    },
                    get value() {
                      return String(entry.value);
                    }
                  })
                }), createComponent2(Show, {
                  get when() {
                    return canSwitchMode();
                  },
                  get children() {
                    return createComponent2(Action, {
                      onClick: () => setMode(nextMode()),
                      hoverBackground: true,
                      get children() {
                        return ["Switch to ", memo2(() => nextMode())];
                      }
                    });
                  }
                })];
              }
            });
          }
        })];
      }
    }), _el$20);
    insert(_el$, createComponent2(BarItem, {
      get active() {
        return panel() === "tools";
      },
      onClick: () => toggle("tools"),
      get children() {
        return [(() => {
          var _el$13 = createElement("text");
          insertNode(_el$13, createTextNode(`Tools`));
          effect((_$p) => setProp(_el$13, "fg", panel() === "tools" ? theme.text.action.primary.focused : theme.text.muted, _$p));
          return _el$13;
        })(), createComponent2(Show, {
          get when() {
            return panel() === "tools";
          },
          get children() {
            return createComponent2(PanelBox, {
              get children() {
                return [createComponent2(PanelTitle, {
                  children: "Tools"
                }), createComponent2(Action, {
                  onClick: () => void dump(),
                  get disabled() {
                    return dumping();
                  },
                  hoverBackground: true,
                  get children() {
                    return dumping() ? "Writing debug snapshot…" : "Write debug snapshot";
                  }
                }), createComponent2(Show, {
                  get when() {
                    return dumpPath();
                  },
                  children: (file) => (() => {
                    var _el$21 = createElement("text");
                    setProp(_el$21, "wrapMode", "word");
                    insert(_el$21, file);
                    effect((_$p) => setProp(_el$21, "fg", elevatedTheme.text.muted, _$p));
                    return _el$21;
                  })()
                }), createComponent2(Show, {
                  get when() {
                    return dumpError();
                  },
                  children: (error) => (() => {
                    var _el$22 = createElement("text");
                    setProp(_el$22, "wrapMode", "word");
                    insert(_el$22, error);
                    effect((_$p) => setProp(_el$22, "fg", elevatedTheme.text.feedback.error.base, _$p));
                    return _el$22;
                  })()
                }), (() => {
                  var _el$15 = createElement("box"), _el$16 = createElement("text");
                  insertNode(_el$15, _el$16);
                  setProp(_el$15, "marginTop", 1);
                  insertNode(_el$16, createTextNode(`Render`));
                  insert(_el$15, createComponent2(Action, {
                    onClick: () => void config.update((draft) => {
                      draft.debug = {
                        ...draft.debug,
                        timing: !timing()
                      };
                    }),
                    hoverBackground: true,
                    get children() {
                      return [memo2(() => timing() ? "[x]" : "[ ]"), " Time to first draw"];
                    }
                  }), null);
                  insert(_el$15, createComponent2(Action, {
                    onClick: () => void config.update((draft) => {
                      draft.debug = {
                        ...draft.debug,
                        turn_tokens: !turnTokens()
                      };
                    }),
                    hoverBackground: true,
                    get children() {
                      return [memo2(() => turnTokens() ? "[x]" : "[ ]"), " Turn token usage"];
                    }
                  }), null);
                  insert(_el$15, createComponent2(Show, {
                    get when() {
                      return Boolean(turnTokens());
                    },
                    get children() {
                      return createComponent2(Action, {
                        onClick: () => void config.update((draft) => {
                          draft.debug = {
                            ...draft.debug,
                            turn_tokens: verboseTurnTokens() ? true : "verbose"
                          };
                        }),
                        hoverBackground: true,
                        get children() {
                          return [memo2(() => verboseTurnTokens() ? "[x]" : "[ ]"), " Turn token usage (verbose)"];
                        }
                      });
                    }
                  }), null);
                  effect((_p$) => {
                    var _v$3 = elevatedTheme.text.base, _v$4 = TextAttributes2.BOLD;
                    _v$3 !== _p$.e && (_p$.e = setProp(_el$16, "fg", _v$3, _p$.e));
                    _v$4 !== _p$.t && (_p$.t = setProp(_el$16, "attributes", _v$4, _p$.t));
                    return _p$;
                  }, {
                    e: void 0,
                    t: void 0
                  });
                  return _el$15;
                })(), createComponent2(For, {
                  get each() {
                    return groups();
                  },
                  children: (group) => (() => {
                    var _el$23 = createElement("box"), _el$24 = createElement("text");
                    insertNode(_el$23, _el$24);
                    setProp(_el$23, "marginTop", 1);
                    insert(_el$24, () => group.title);
                    insert(_el$23, createComponent2(For, {
                      get each() {
                        return group.entries;
                      },
                      children: (entry) => createComponent2(Row, {
                        get label() {
                          return entry.key;
                        },
                        get value() {
                          return String(entry.value);
                        }
                      })
                    }), null);
                    effect((_p$) => {
                      var _v$5 = elevatedTheme.text.base, _v$6 = TextAttributes2.BOLD;
                      _v$5 !== _p$.e && (_p$.e = setProp(_el$24, "fg", _v$5, _p$.e));
                      _v$6 !== _p$.t && (_p$.t = setProp(_el$24, "attributes", _v$6, _p$.t));
                      return _p$;
                    }, {
                      e: void 0,
                      t: void 0
                    });
                    return _el$23;
                  })()
                })];
              }
            });
          }
        })];
      }
    }), _el$20);
    insert(_el$, createComponent2(BarItem, {
      active: false,
      onClick: () => {
        close();
        dialog.replace(() => createComponent2(DialogExperiments, {}));
      },
      get children() {
        var _el$18 = createElement("text");
        insertNode(_el$18, createTextNode(`Experiments`));
        effect((_$p) => setProp(_el$18, "fg", theme.text.muted, _$p));
        return _el$18;
      }
    }), _el$20);
    setProp(_el$20, "flexGrow", 1);
    setProp(_el$20, "minWidth", 0);
    insert(_el$20, createComponent2(TimeToFirstDraw, {
      get visible() {
        return timing();
      },
      width: "100%",
      get fg() {
        return theme.text.muted;
      },
      label: "Time to first draw"
    }));
    effect((_$p) => setProp(_el$, "backgroundColor", theme.decrease(theme.background.base), _$p));
    return _el$;
  })();
}
function BarItem(props) {
  const theme = useTheme();
  const renderer = useRenderer();
  const [hovered, setHovered] = createSignal(false);
  return (() => {
    var _el$25 = createElement("box"), _el$26 = createElement("box");
    insertNode(_el$25, _el$26);
    setProp(_el$25, "position", "relative");
    setProp(_el$25, "height", 1);
    setProp(_el$25, "flexDirection", "row");
    setProp(_el$25, "paddingLeft", 1);
    setProp(_el$25, "paddingRight", 1);
    setProp(_el$25, "onMouseOver", () => setHovered(true));
    setProp(_el$25, "onMouseOut", () => setHovered(false));
    setProp(_el$25, "onMouseUp", () => {
      if (renderer.getSelection()?.getSelectedText()) return;
      props.onClick();
    });
    setProp(_el$26, "flexDirection", "row");
    insert(_el$26, () => props.children);
    effect((_p$) => {
      var _v$7 = props.active ? 2500 : void 0, _v$8 = props.active ? theme.background.action.primary.focused : hovered() ? theme.background.action.primary.hovered : void 0;
      _v$7 !== _p$.e && (_p$.e = setProp(_el$25, "zIndex", _v$7, _p$.e));
      _v$8 !== _p$.t && (_p$.t = setProp(_el$25, "backgroundColor", _v$8, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$25;
  })();
}
function PanelBox(props) {
  const theme = useTheme();
  const renderer = useRenderer();
  return (() => {
    var _el$27 = createElement("box");
    setProp(_el$27, "position", "absolute");
    setProp(_el$27, "zIndex", 2600);
    setProp(_el$27, "bottom", 1);
    setProp(_el$27, "left", -1);
    setProp(_el$27, "width", 42);
    setProp(_el$27, "paddingLeft", 2);
    setProp(_el$27, "paddingRight", 2);
    setProp(_el$27, "paddingTop", 1);
    setProp(_el$27, "paddingBottom", 1);
    setProp(_el$27, "flexDirection", "column");
    setProp(_el$27, "onMouseUp", (event) => {
      if (renderer.getSelection()?.getSelectedText()) return;
      event.stopPropagation();
    });
    insert(_el$27, () => props.children);
    effect((_$p) => setProp(_el$27, "backgroundColor", theme.background.raised.base, _$p));
    return _el$27;
  })();
}
function PanelTitle(props) {
  const theme = useTheme();
  return (() => {
    var _el$28 = createElement("text");
    setProp(_el$28, "marginBottom", 1);
    insert(_el$28, () => props.children);
    effect((_p$) => {
      var _v$9 = theme.text.base, _v$0 = TextAttributes2.BOLD;
      _v$9 !== _p$.e && (_p$.e = setProp(_el$28, "fg", _v$9, _p$.e));
      _v$0 !== _p$.t && (_p$.t = setProp(_el$28, "attributes", _v$0, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$28;
  })();
}
function Row(props) {
  const theme = useTheme();
  return (() => {
    var _el$29 = createElement("box"), _el$30 = createElement("text"), _el$31 = createElement("box"), _el$32 = createElement("text");
    insertNode(_el$29, _el$30);
    insertNode(_el$29, _el$31);
    insertNode(_el$29, _el$32);
    setProp(_el$29, "flexDirection", "row");
    insert(_el$30, () => props.label);
    setProp(_el$31, "flexGrow", 1);
    insert(_el$32, () => props.value);
    effect((_p$) => {
      var _v$1 = theme.text.muted, _v$10 = theme.text.base;
      _v$1 !== _p$.e && (_p$.e = setProp(_el$30, "fg", _v$1, _p$.e));
      _v$10 !== _p$.t && (_p$.t = setProp(_el$32, "fg", _v$10, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$29;
  })();
}
function Action(props) {
  const theme = useTheme();
  const [hovered, setHovered] = createSignal(false);
  return (() => {
    var _el$33 = createElement("box"), _el$34 = createElement("text");
    insertNode(_el$33, _el$34);
    setProp(_el$33, "onMouseOver", () => setHovered(true));
    setProp(_el$33, "onMouseOut", () => setHovered(false));
    setProp(_el$33, "onMouseUp", (event) => {
      event.stopPropagation();
      if (!props.disabled) props.onClick();
    });
    insert(_el$34, () => props.children);
    effect((_p$) => {
      var _v$11 = props.hoverBackground && hovered() && !props.disabled ? theme.background.raised.high : void 0, _v$12 = props.disabled ? theme.text.muted : theme.text.action.primary.base;
      _v$11 !== _p$.e && (_p$.e = setProp(_el$33, "backgroundColor", _v$11, _p$.e));
      _v$12 !== _p$.t && (_p$.t = setProp(_el$34, "fg", _v$12, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$33;
  })();
}
function cpuPercent(microseconds, milliseconds) {
  if (milliseconds <= 0) return 0;
  return Math.max(0, microseconds / (milliseconds * 10));
}
function ProcessStat(props) {
  const theme = useTheme();
  const value = () => {
    const value2 = props.values.at(-1);
    if (value2 === void 0) return "--";
    return `${value2.toFixed(props.decimals ?? 1)}${props.unit}`;
  };
  return (() => {
    var _el$35 = createElement("box"), _el$36 = createElement("box"), _el$37 = createElement("text"), _el$38 = createElement("box"), _el$39 = createElement("text"), _el$40 = createElement("box"), _el$41 = createElement("text");
    insertNode(_el$35, _el$36);
    insertNode(_el$35, _el$38);
    insertNode(_el$35, _el$40);
    setProp(_el$35, "flexDirection", "row");
    insertNode(_el$36, _el$37);
    setProp(_el$36, "width", 7);
    insert(_el$37, () => props.label);
    insertNode(_el$38, _el$39);
    setProp(_el$38, "flexGrow", 1);
    insert(_el$39, () => brailleGraph(props.values));
    insertNode(_el$40, _el$41);
    setProp(_el$40, "width", 8);
    setProp(_el$40, "alignItems", "flex-end");
    insert(_el$41, value);
    effect((_p$) => {
      var _v$13 = theme.text.muted, _v$14 = props.values.length ? theme.text.base : theme.text.muted, _v$15 = props.values.length ? theme.text.base : theme.text.muted;
      _v$13 !== _p$.e && (_p$.e = setProp(_el$37, "fg", _v$13, _p$.e));
      _v$14 !== _p$.t && (_p$.t = setProp(_el$39, "fg", _v$14, _p$.t));
      _v$15 !== _p$.a && (_p$.a = setProp(_el$41, "fg", _v$15, _p$.a));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0
    });
    return _el$35;
  })();
}
function runtimeStatus(samples) {
  const latest = samples.at(-1)?.time;
  if (latest === void 0) return "normal";
  const delay = Math.max(0, ...samples.filter((sample) => sample.time > latest - statusWindowMilliseconds).map((sample) => sample.delay));
  if (delay >= 100) return "high";
  if (delay >= 20) return "medium";
  return "normal";
}
function statusIcon(status) {
  if (status === "high") return "●";
  if (status === "medium") return "⦿";
  return "○";
}
function connectionIndicator(status, attempt) {
  if (status === "connected") return {
    state: "connected",
    icon: "✓"
  };
  if (status === "reconnecting" && attempt >= 3) return {
    state: "disconnected",
    icon: "×"
  };
  return {
    state: "reconnecting",
    icon: "↻"
  };
}
function brailleGraph(values, width = graphWidth) {
  const min = Math.min(...values);
  const range = Math.max(...values) - min;
  const points = [...Array(width * 2 - values.length).fill(values.at(0)), ...values].slice(-width * 2);
  const dots = [[6, 2, 1, 0], [7, 5, 4, 3]];
  return Array.from({
    length: width
  }, (_, index) => {
    const bits = [points[index * 2], points[index * 2 + 1]].reduce((result, value, column) => {
      if (value === void 0) return result;
      const height = 1 + Math.round((range === 0 ? 0 : (value - min) / range) * 3);
      return dots[column].slice(0, height).reduce((bits2, dot) => bits2 | 1 << dot, result);
    }, 0);
    return String.fromCodePoint(10240 + bits);
  }).join("");
}

export { DevToolsBar, brailleGraph, connectionIndicator, runtimeStatus, statusIcon };
